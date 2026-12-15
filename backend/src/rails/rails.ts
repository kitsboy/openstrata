/**
 * Sovereign payment rails — Bitcoin + Layer-2 acceptance layer.
 *
 * Covers the framework doc's Bitcoin rail (3-of-5 PSBT + Lightning) and the
 * follow-on rails Cam asked to prepare for: Lightning Network (LNURL/BOLT-12),
 * Liquid (L-USD/L-BTC), PayNym (BIP-47 payment codes), Bitcoin mainnet, and
 * Nostr identity. Guiding principle (PRODUCT-PLAN): **fiat primary, Bitcoin
 * additive, never custody.**
 *
 * This module is PURE + deterministic: it validates recipients, builds
 * rail-specific invoices/requests with a shared `referenceCode` (so Ziggy +
 * the trust ledger can reconcile the same way e-transfers do), and enforces
 * the LNURL 15-minute CAD rate-lock window. Network calls (LND/Liquid/Nostr
 * relays) are behind seams the operator wires when those daemons exist.
 *
 * The `label` on every invoice is a **per-site receive label**
 * (`receive-label.ts`) rather than the rail's own name: the rail name is the
 * same string in every Give A Bit project, so it left a node operator or a
 * council unable to tell whose money had arrived. The rail's display name still
 * travels alongside it as `railName`.
 */

import { ECDH, createHash } from 'node:crypto';
import { SITE_SLUG, receiveLabelFor } from './receive-label.js';

export type Rail = 'fiat' | 'onchain' | 'lightning' | 'liquid' | 'paynym_bip47' | 'nostr';
export type RailNetwork = 'mainnet' | 'testnet';
export type Currency = 'CAD' | 'BTC' | 'USDT';

export interface RailConfig {
  enabled: boolean;
  endpoint?: string; // LND / Liquid JSON-RPC / relay URL
  network?: RailNetwork;
}

export interface RailRegistry {
  [rail: string]: RailConfig;
}

export interface PaymentRequestSeed {
  /** Caller-supplied unique id for this request (for idempotency/reference). */
  refId: string;
  communityId: string;
  /** Per-unit ledger reference, e.g. 'unit-302'. */
  unitRef: string;
  /** Amount in integer fiat basis points (100 bp = 1.00), or sat if rail is BTC-only. */
  amountBasis: number;
  currency: Currency;
  rail: Rail;
  note?: string;
}

const RAIL_NAMES: Record<Rail, string> = {
  fiat: 'Fiat',
  onchain: 'Bitcoin (on-chain)',
  lightning: 'Lightning Network',
  liquid: 'Liquid Network',
  paynym_bip47: 'PayNym (BIP-47)',
  nostr: 'Nostr'
};

export type ValidateResult = { ok: true } | { ok: false; reason: string };

/**
 * Deterministic reference code shared across every rail so Ziggy reconciliation
 * and the ledger can match a confirmed payment back to a unit + request.
 */
export function referenceCodeFor(seed: {
  refId: string;
  unitRef: string;
}): string {
  const unit = seed.unitRef.replace(/[^a-zA-Z0-9]/g, '');
  return `pay-${seed.refId}-${unit}`.toLowerCase();
}

// ---------------------------------------------------------------------------
// Address / identifier validation
// ---------------------------------------------------------------------------

const BECH32 = /^(bc1|lnbc|lntb|lnurl|lnbcrt|belnp|blnb)[0-9a-z]{4,}$/i;

export function validateOnchainAddress(addr: string): ValidateResult {
  const a = addr.trim();
  if (!a) return { ok: false, reason: 'empty address' };
  // Legacy P2PKH/P2SH — format-only (base58check is wallet-side).
  // Mainnet prefixes are 1/3; testnet prefixes are m/n/2.
  if (/^[13mn2][1-9A-HJ-NP-Za-km-z]{25,40}$/.test(a)) return { ok: true };
  // Bech32 / bech32m with real BIP-173 checksum.
  if (/^(bc1|tb1)/i.test(a)) {
    const dec = decodeBech32(a);
    if (!dec || !['bc', 'tb'].includes(dec.hrp) || !dec.data.length) {
      return { ok: false, reason: 'bad bech32 checksum or hrp' };
    }
    const version = dec.data[0];
    if (version === 0 && !dec.bech32m) return { ok: true }; // segwit v0
    if (version === 1 && dec.bech32m) return { ok: true }; // taproot v1
    return { ok: false, reason: 'unsupported witness version' };
  }
  return { ok: false, reason: 'not a valid Bitcoin on-chain address' };
}

export function validateLightning(recipient: string): ValidateResult {
  const r = recipient.trim();
  if (/^lightning:\/\//i.test(r)) return { ok: true };
  const rr = r.toLowerCase();
  if (rr.startsWith('lnbc') || rr.startsWith('lntb') || rr.startsWith('lnbcrt')) {
    // BOLT-11 invoices are bech32; require a valid checksum.
    const dec = decodeBech32(rr);
    return dec && dec.data.length >= 4
      ? { ok: true }
      : { ok: false, reason: 'malformed or invalid-checksum Lightning invoice' };
  }
  if (rr.startsWith('lnurl')) {
    // LNURL strings are bech32 too; checksum-verify when possible.
    const dec = decodeBech32(rr);
    return dec && dec.data.length >= 8 ? { ok: true } : { ok: false, reason: 'malformed LNURL' };
  }
  return { ok: false, reason: 'expected an LNURL or BOLT-11 invoice' };
}

export function validateLiquid(addr: string): ValidateResult {
  const a = addr.trim();
  // Liquid confidential addresses begin EX then a long base58/bech32 body.
  if (/^(ex[0-9a-z]{50,100}|EX[0-9A-Za-z]{50,100})$/.test(a)) return { ok: true };
  if (/^(M|Q)[1-9A-HJ-NP-Za-km-z]{25,40}$/.test(a)) return { ok: true };
  if (/^(ert1|lq1|ex1)[0-9a-z]{39,90}$/i.test(a)) return { ok: true };
  return { ok: false, reason: 'not a valid Liquid address' };
}

export function validatePayNym(recipient: string): ValidateResult {
  // BIP-47 payment codes are an 80-byte base58 payload beginning 'PM8T' and are
  // usually ~95-110 chars. Format + length sanity only (no checksum yet).
  const p = recipient.trim();
  if (!/^PM8T[A-Za-z0-9]+$/.test(p)) {
    return { ok: false, reason: 'invalid BIP-47 payment code (expected PM8T...) / PayNym' };
  }
  if (p.length < 90 || p.length > 116) {
    return { ok: false, reason: 'unexpected PayNym length' };
  }
  return { ok: true };
}

export function validateNostrNpub(npub: string): ValidateResult {
  const n = npub.trim();
  if (n.startsWith('npub')) {
    const dec = decodeBech32(n);
    // A 32-byte secp256k1 pubkey encodes to 52 five-bit data words.
    if (dec && dec.hrp === 'npub' && dec.data.length === 52) {
      return { ok: true };
    }
    return { ok: false, reason: 'invalid npub checksum' };
  }
  // Accept a raw 64-char hex pubkey too (many keys are kept in hex).
  if (/^[0-9a-f]{64}$/i.test(n)) return { ok: true };
  return { ok: false, reason: 'expected an npub (bech32) or 64-char hex public key' };
}

export function validateRailRecipient(rail: Rail, recipient: string): ValidateResult {
  switch (rail) {
    case 'onchain':
      return validateOnchainAddress(recipient);
    case 'lightning':
      return validateLightning(recipient);
    case 'liquid':
      return validateLiquid(recipient);
    case 'paynym_bip47':
      return validatePayNym(recipient);
    case 'nostr':
      return validateNostrNpub(recipient);
    case 'fiat':
      return recipient ? { ok: true } : { ok: false, reason: 'fiat rails need an account reference' };
    default:
      return { ok: false, reason: `unsupported rail '${rail}'` };
  }
}

// ---------------------------------------------------------------------------
// Quoting / invoice building
// ---------------------------------------------------------------------------

export interface RailInvoice {
  rail: Rail;
  /** Per-site receive label, e.g. `OST northgate U302 pay-9142`. */
  label: string;
  /** The rail's own display name, e.g. `Lightning Network`. */
  railName: string;
  referenceCode: string;
  recipient: string;
  network?: RailNetwork;
  /** Invoice string for LN / Liquid asset / on-chain address; identity for Nostr. */
  invoice?: string;
  /** Fiat-equivalent locked (bp) for convertible rails; undefined for pure BTC. */
  fiatLockedBasis?: number;
  /** Raw units: sat for BTC rails, sats for LN, fiat bp otherwise. */
  amountSat?: number;
  /**
   * CAD per BTC the sats were computed with (`toInt` of the supplied rate).
   * Absent when that rate is not positive — missing means unknown, not zero.
   */
  cadPerBtc?: number;
  expiresAt?: string; // ISO; required for LNURL rate lock
  note?: string;
}

/** Raw requested amount in BTC sats for a rail that transacts in BTC. */
export function railIsBitcoinDenominated(rail: Rail): boolean {
  return ['onchain', 'lightning', 'liquid', 'paynym_bip47'].includes(rail);
}

/**
 * Build a rail invoice/request. Applies per-rail rules:
 *  - lightning: sets an expiry 15 minutes from `nowUtc` (LNURL CAD rate lock).
 *  - bitcoin-denominated rails parse the CAD basis into sats using the supplied
 *    `cadPerBtc` (string or number), rounding to 0 sats fraud-check (>= 1).
 *    A positive `toInt` rate is echoed as `cadPerBtc`. Omitted when the rate is 0.
 *  - fiat quotes echo that same positive rate; they do not invent one.
 *  - nostr: emits an npub notice (identity, not a transfer) — no amount, no rate.
 */
export function quotePayment(
  seed: PaymentRequestSeed,
  recipient: string,
  nowUtc = new Date(),
  cadPerBtc: number | string = 0
): RailInvoice {
  if (!seed.refId || !seed.unitRef) throw new Error('refId and unitRef are required');
  if (seed.communityId && seed.amountBasis < 0) throw new Error('amount must be non-negative');

  const validated = validateRailRecipient(seed.rail, recipient);
  if (!validated.ok) throw new Error(validated.reason);

  const referenceCode = referenceCodeFor(seed);
  const base: RailInvoice = {
    rail: seed.rail,
    // Per-site, derived from the same keys the payment request persists, so the
    // label on the node, on the invoice and on the stored row can never drift.
    label: receiveLabelFor({
      site: SITE_SLUG,
      communityId: seed.communityId,
      unitRef: seed.unitRef,
      refId: seed.refId
    }),
    railName: RAIL_NAMES[seed.rail],
    referenceCode,
    recipient,
    note: seed.note
  };

  if (seed.rail === 'lightning') {
    const expiresAt = new Date(nowUtc.getTime() + 15 * 60 * 1000);
    const rate = toInt(cadPerBtc);
    return {
      ...base,
      invoice: recipient,
      amountSat: satsFromCadBasis(seed.amountBasis, rate),
      fiatLockedBasis: seed.amountBasis,
      expiresAt: expiresAt.toISOString(),
      ...echoedCadPerBtc(rate)
    };
  }

  if (railIsBitcoinDenominated(seed.rail)) {
    const rate = toInt(cadPerBtc);
    return {
      ...base,
      invoice: recipient,
      network: 'mainnet',
      amountSat: satsFromCadBasis(seed.amountBasis, rate),
      fiatLockedBasis: seed.amountBasis,
      ...echoedCadPerBtc(rate)
    };
  }

  if (seed.rail === 'nostr') {
    // Nostr is identity/notification, not a transfer; no amount required.
    return { ...base, note: seed.note ?? `dm to ${seed.unitRef}` };
  }

  // fiat — no sat conversion, but a positive supplied rate is still the one quoted.
  return { ...base, fiatLockedBasis: seed.amountBasis, ...echoedCadPerBtc(toInt(cadPerBtc)) };
}

/** Attach the rate actually used. Zero (and non-positive) is omitted, not stored as 0. */
function echoedCadPerBtc(rate: number): { cadPerBtc: number } | Record<string, never> {
  return rate > 0 ? { cadPerBtc: rate } : {};
}

function toInt(v: number | string): number {
  const n = typeof v === 'string' ? parseFloat(v) : v;
  return Number.isFinite(n) ? n : 0;
}

/** Convert a CAD basis amount to sats at a given CAD/BTC rate (1 BTC = 100M sats). */
export function satsFromCadBasis(cadBasis: number, cadPerBtc: number): number {
  if (cadPerBtc <= 0) return 0;
  const cad = cadBasis / 100;
  const btc = cad / cadPerBtc;
  return Math.max(1, Math.round(btc * 100_000_000));
}

/** Compute the enabled rails from a registry (for /api/v1/rails/status). */
export function enabledRails(registry: RailRegistry): Array<{ rail: Rail; name: string; enabled: boolean; endpoint?: string }> {
  return (Object.keys(RAIL_NAMES) as Rail[]).map((rail) => {
    const cfg = registry[rail] ?? { enabled: false };
    return { rail, name: RAIL_NAMES[rail], enabled: !!cfg.enabled, endpoint: cfg.endpoint };
  });
}

export const RAIL_NAMES_BY_KEY = RAIL_NAMES;

// ---------------------------------------------------------------------------
// Bech32 / bech32m (BIP-173) checksum verification
// ---------------------------------------------------------------------------

const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

function polymod(values: number[]): number {
  const GENERATOR = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const value of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ value;
    for (let i = 0; i < 5; i++) {
      if ((top >>> i) & 1) chk ^= GENERATOR[i];
    }
  }
  return chk;
}

function hrpExpand(hrp: string): number[] {
  const hi: number[] = [];
  const lo: number[] = [];
  for (let i = 0; i < hrp.length; i++) {
    const c = hrp.charCodeAt(i) >> 5;
    hi.push(c);
  }
  for (let i = 0; i < hrp.length; i++) {
    lo.push(hrp.charCodeAt(i) & 31);
  }
  return [...hi, 0, ...lo];
}

function createChecksum(hrp: string, data: number[], bech32m: boolean): number[] {
  const values = [...hrpExpand(hrp), ...data, 0, 0, 0, 0, 0, 0];
  const mod = polymod(values) ^ (bech32m ? 0x2bc830a3 : 1);
  const ret: number[] = [];
  for (let i = 0; i < 6; i++) ret.push((mod >>> (5 * (5 - i))) & 31);
  return ret;
}

/** Encode a bech32 (bech32m=false) string from an hrp + five-bit data words. */
export function bech32Encode(hrp: string, data: number[], bech32m = false): string {
  const checksum = createChecksum(hrp, data, bech32m);
  const all = [...data, ...checksum];
  const charset = CHARSET;
  return `${hrp}1${all.map((w) => charset[w]).join('')}`;
}

/**
 * Decode a bech32/bech32m string, verifying the checksum per BIP-173.
 * Returns `null` when the format or checksum is invalid.
 */
export function decodeBech32(str: string): {
  hrp: string;
  data: number[];
  bech32m: boolean;
} | null {
  const s = str.trim().toLowerCase();
  const pos = s.lastIndexOf('1');
  if (pos < 1 || pos + 7 > s.length) return null;
  const hrp = s.slice(0, pos);
  const dataPart = s.slice(pos + 1);
  if (!hrp || !/^[a-z0-9]+$/.test(dataPart)) return null;
  if (dataPart.length < 6) return null;
  const words = dataPart.split('').map((c) => CHARSET.indexOf(c));
  if (words.some((w) => w === -1)) return null;

  const values = [...hrpExpand(hrp), ...words];
  const check = polymod(values);
  if (check === 1) return { hrp, data: words.slice(0, -6), bech32m: false };
  if (check === 0x2bc830a3) return { hrp, data: words.slice(0, -6), bech32m: true };
  return null;
}

// ---------------------------------------------------------------------------
// Pluggable CAD/BTC rate provider
// ---------------------------------------------------------------------------

export interface RateProvider {
  cadPerBtc(): Promise<number | null>;
}

/**
 * Static/env-backed rate provider (off by default until a live feed exists).
 * `staticCadPerBtc` is read from env `CAD_PER_BTC`; can be overridden in tests.
 * A `cacheMs` lets the operator request fresh values later without the provider
 * knowing about the upstream API.
 */
export class StaticRateProvider implements RateProvider {
  private cache: { at: number; value: number | null } = { at: 0, value: null };

  constructor(private readonly options: { rate?: number; cacheMs?: number } = {}) {
    const fromEnv = Number(process.env.CAD_PER_BTC);
    const rate = this.options.rate ?? (Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : null);
    this.cache = { at: this.options.rate ? 0 : Date.now(), value: rate };
  }

  async cadPerBtc(): Promise<number | null> {
    const { cacheMs = 60_000 } = this.options;
    if (this.cache.value !== null && Date.now() - this.cache.at < cacheMs) {
      return this.cache.value;
    }
    // Seam: replace the static value with a live fetch from your FX/BTC provider.
    return this.cache.value;
  }
}

// ---------------------------------------------------------------------------
// Deterministic per-unit receive addresses from a BIP-32 xpub (watch-only)
// ---------------------------------------------------------------------------

const PUBLIC_XPUB_VERSIONS = new Map([
  ['0488b21e', { network: 'mainnet' }], // xpub
  ['049d7cb2', { network: 'mainnet' }], // ypub
  ['04b24746', { network: 'mainnet' }], // zpub
  ['0295b43f', { network: 'mainnet' }], // Ypub
  ['02aa7ed3', { network: 'mainnet' }], // Zpub
  ['02facafd', { network: 'mainnet' }], // xpub multisig
  ['04b2430c', { network: 'mainnet' }], // zpub multisig
  ['043587cf', { network: 'testnet' }], // tpub
  ['044a5262', { network: 'testnet' }], // upub
  ['045f1cf6', { network: 'testnet' }], // vpub
  ['024289ef', { network: 'testnet' }], // Upub
  ['02575483', { network: 'testnet' }] // Ypub testnet multisig
]);

function decodeExtendedPublicKey(value: string): { network: RailNetwork } | null {
  if (value.length < 100 || value.length > 120) return null;
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let number = 0n;
  for (const char of value) {
    const digit = alphabet.indexOf(char);
    if (digit < 0) return null;
    number = number * 58n + BigInt(digit);
  }
  const bytes: number[] = [];
  while (number > 0n) {
    bytes.unshift(Number(number & 0xffn));
    number >>= 8n;
  }
  for (let i = 0; i < value.length && value[i] === '1'; i++) bytes.unshift(0);
  const decoded = Buffer.from(bytes);
  if (decoded.length !== 82) return null;
  const body = decoded.subarray(0, 78);
  const checksum = createHash('sha256').update(createHash('sha256').update(body).digest()).digest().subarray(0, 4);
  if (!checksum.equals(decoded.subarray(78))) return null;
  const version = PUBLIC_XPUB_VERSIONS.get(body.subarray(0, 4).toString('hex'));
  const chainCode = body.subarray(13, 45);
  const compressedKey = body.subarray(45, 78);
  if (!version || chainCode.length !== 32 || chainCode.every((byte) => byte === 0) ||
      (compressedKey[0] !== 0x02 && compressedKey[0] !== 0x03)) return null;
  try {
    const converted = ECDH.convertKey(compressedKey, 'secp256k1', undefined, undefined, 'compressed');
    if (!converted.equals(compressedKey)) return null;
  } catch {
    return null;
  }
  return { network: version.network as RailNetwork };
}

export interface XpubDeriveResult {
  /** Returned only from the pure validator; never serialize through a route. */
  xpub: string;
  network: RailNetwork;
  unitId: string;
  /** BIP32 path for the deterministic child index. */
  path: string;
  index: number;
  /** Raw segmented-witness bytes when derivation is integrated; format-only stub today. */
  note: string;
}

/** Deterministic, non-negative child index for a unit (stable across calls). */
export function unitChildIndex(unitRef: string): number {
  let h = 2166136261;
  for (const ch of unitRef) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) >>> 0; // unsigned 32-bit
}

/**
 * Validate the serialized extended public key and return a deterministic
 * path selected from the unit reference. This does not derive an address:
 * hardened BIP-84 account derivation cannot be performed from an account xpub.
 */
export function deriveUnitAddress(
  xpub: string,
  unitRef: string,
  expectedNetwork?: RailNetwork
): XpubDeriveResult {
  const decoded = decodeExtendedPublicKey(xpub);
  if (!decoded) throw new Error('invalid extended public key or checksum');
  if (expectedNetwork && decoded.network !== expectedNetwork) throw new Error(`extended public key network does not match ${expectedNetwork}`);
  const network = decoded.network as RailNetwork;
  const index = unitChildIndex(unitRef);
  const hardening = "84'"; // BIP-84 native segwit across mainnet/testnet
  const coin = network === 'mainnet' ? 0 : 1;
  return {
    xpub,
    network,
    unitId: unitRef,
    index,
    path: `m/${hardening}/${coin}'/0'/${index}`,
    note:
      'Path-selected deterministically from the unit ref; address bytes require a BIP32/secp256k1 library to materialize.'
  };
}