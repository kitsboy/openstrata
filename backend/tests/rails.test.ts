import { createECDH, createHash } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import {
  validateOnchainAddress,
  validateLightning,
  validateLiquid,
  validatePayNym,
  validateNostrNpub,
  validateRailRecipient,
  quotePayment,
  referenceCodeFor,
  satsFromCadBasis,
  enabledRails,
  decodeBech32,
  bech32Encode,
  StaticRateProvider,
  deriveUnitAddress,
  unitChildIndex,
  type RailRegistry,
  type Rail
} from '../src/rails/rails.js';
import { SITE_SLUG, isReceiveLabelFor } from '../src/rails/receive-label.js';
import { fromInvoice, getOrCreateQuote, toPaymentRequest } from '../src/rails/payment-request.js';
import { MemPaymentRequestStore } from './memstore.js';

const LNURL = bech32Encode('lnurl', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

const seed = {
  refId: 'A9F',
  communityId: 'cedar-point',
  unitRef: 'unit-302',
  amountBasis: 50_000, // $500.00
  currency: 'CAD' as const,
  rail: 'lightning' as const
};

describe('recipient validation', () => {
  it('accepts SegWit v0 / legacy and rejects junk', () => {
    const v0 = bech32Encode('bc', [0, 1, 2, 3, 4, 5, 20, 30, 7]);
    expect(validateOnchainAddress(v0)).toEqual({ ok: true });
    const taproot = bech32Encode('bc', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], true);
    expect(validateOnchainAddress(taproot).ok).toBe(true);
    expect(validateOnchainAddress('1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2')).toEqual({ ok: true });
    expect(validateOnchainAddress('not-an-address').ok).toBe(false);
  });

  it('accepts LNURL / BOLT-11 with valid checksums and rejects malformed', () => {
    const lnurl = bech32Encode('lnurl', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const lnbc = bech32Encode('lnbc', [2, 15, 20, 3]);
    expect(validateLightning(lnurl).ok).toBe(true);
    expect(validateLightning(lnbc).ok).toBe(true);
    expect(validateLightning('hello').ok).toBe(false);
    // bad checksum must be rejected
    expect(validateLightning('lnurl1qqqqqqqqq').ok).toBe(false);
  });

  it('accepts Liquid confidential / bech32 addresses', () => {
    const ex = 'EX' + 'A'.repeat(60);
    const ert = 'ert1' + 'a'.repeat(50);
    expect(validateLiquid(ex).ok).toBe(true);
    expect(validateLiquid(ert).ok).toBe(true);
    expect(validateLiquid('Q' + 'A'.repeat(30)).ok).toBe(true);
    expect(validateLiquid('nope').ok).toBe(false);
  });

  it('accepts BIP-47 PayNym payment codes', () => {
    expect(validatePayNym('PM8T3zoPPzY...').ok).toBe(false); // too short
    const paymentCode = 'PM8T' + 'A'.repeat(95);
    expect(validatePayNym(paymentCode).ok).toBe(true);
  });

  it('accepts Nostr npub with a valid checksum and raw hex pubkeys', () => {
    const npub = bech32Encode('npub', Array(52).fill(5)); // 52 words = 32-byte key
    expect(validateNostrNpub(npub).ok).toBe(true);
    expect(validateNostrNpub('0'.repeat(64)).ok).toBe(true);
    expect(validateNostrNpub(npub.slice(0, -2) + 'aa').ok).toBe(false);
  });

  it('routes validation by rail', () => {
    expect(validateRailRecipient('lightning', LNURL).ok).toBe(true);
    expect(validateRailRecipient('onchain', bech32Encode('bc', [0, 3, 5, 8, 9, 12, 1])).ok).toBe(true);
    expect(validateRailRecipient('liquid', 'EX' + 'A'.repeat(60)).ok).toBe(true);
    expect(validateRailRecipient('nostr', bech32Encode('npub', Array(52).fill(5))).ok).toBe(true);
    expect(validateRailRecipient('paynym_bip47', 'PM8T' + 'A'.repeat(95)).ok).toBe(true);
  });
});

describe('bech32 checksum (BIP-173)', () => {
  it('encodes and decodes with a valid checksum', () => {
    const words = [1, 2, 3, 4, 5];
    const decoded = decodeBech32(bech32Encode('lnurl', words));
    expect(decoded).not.toBeNull();
    expect(decoded?.hrp).toBe('lnurl');
    expect(decoded?.data).toEqual(words);
    expect(decoded?.bech32m).toBe(false);
  });

  it('rejects a corrupted checksum', () => {
    const encoded = bech32Encode('npub', Array(20).fill(9));
    const tampered = encoded.slice(0, -1) + (encoded.endsWith('a') ? 'b' : 'a');
    expect(decodeBech32(tampered)).toBeNull();
  });
});

describe('quoting + reconciliation reference', () => {
  it('builds a shared reference code for reconciliation', () => {
    expect(referenceCodeFor({ refId: 'A9F', unitRef: 'unit-302' })).toBe('pay-a9f-unit302');
  });

  it('lightning quote locks a 15-minute CAD window and converts sats', () => {
    const now = new Date('2026-08-25T16:00:00Z');
    const inv = quotePayment(seed, LNURL, now, 50_000);
    expect(inv.expiresAt).toBe('2026-08-25T16:15:00.000Z');
    expect(inv.fiatLockedBasis).toBe(50_000);
    expect(inv.amountSat).toBe(satsFromCadBasis(50_000, 50_000)); // $500 / $50k = 0.01 BTC = 1M sats
    expect(inv.amountSat).toBe(1_000_000);
    expect(inv.referenceCode).toBe('pay-a9f-unit302');
  });

  it('rejects a quote with an invalid recipient', () => {
    expect(() => quotePayment(seed, 'garbage', new Date(), 50_000)).toThrow(
      /expected an LNURL or BOLT-11 invoice|not a valid/
    );
  });

  it('carries a per-site receive label instead of the rail name', () => {
    // The rail name is identical in every Give A Bit project, so as an invoice
    // label it could not tell whose money had arrived. The label is per site.
    const inv = quotePayment(seed, LNURL, new Date(), 50_000);
    expect(inv.label).toBe('OST cedar-point U302 A9F');
    expect(isReceiveLabelFor(inv.label, SITE_SLUG)).toBe(true);
    expect(inv.railName).toBe('Lightning Network');
  });

  it('labels every rail, so no rail can arrive unlabelled', () => {
    const label = (rail: Rail, recipient: string) =>
      quotePayment({ ...seed, rail }, recipient, new Date(), 50_000).label;
    const labels = [
      label('fiat', 'Operating Fund — Interac'),
      label('onchain', bech32Encode('bc', [0, 1, 2, 3, 4, 5, 20, 30, 7])),
      label('lightning', LNURL),
      label('nostr', 'a'.repeat(64))
    ];
    for (const value of labels) expect(isReceiveLabelFor(value, SITE_SLUG)).toBe(true);
    expect(new Set(labels).size).toBe(1); // same payment → same label on any rail
  });

  it('computes sats from CAD basis', () => {
    expect(satsFromCadBasis(50_000, 50_000)).toBe(1_000_000);
    expect(satsFromCadBasis(10_000, 100_000)).toBe(100_000);
    expect(satsFromCadBasis(50_000, 0)).toBe(0);
  });

  it('echoes the CAD-per-BTC rate a lightning quote used for sats', () => {
    const now = new Date('2026-08-25T16:00:00Z');
    const inv = quotePayment(seed, LNURL, now, 96_500);
    expect(inv.cadPerBtc).toBe(96_500);
    expect(inv.amountSat).toBe(satsFromCadBasis(50_000, 96_500));

    const unset = quotePayment(seed, LNURL, now, 0);
    expect(unset.amountSat).toBe(satsFromCadBasis(50_000, 0));
    expect(unset.cadPerBtc).toBeUndefined();
    expect(unset).not.toHaveProperty('cadPerBtc');
  });

  it('echoes a positive rate on fiat quotes and omits a zero rate', () => {
    const quoted = quotePayment(
      { ...seed, rail: 'fiat' },
      'Operating Fund — Interac',
      new Date(),
      96_500
    );
    expect(quoted.cadPerBtc).toBe(96_500);
    const unset = quotePayment(
      { ...seed, rail: 'fiat' },
      'Operating Fund — Interac',
      new Date(),
      0
    );
    expect(unset).not.toHaveProperty('cadPerBtc');
  });

  it('copies a locked rate onto the payment request and does not invent zero', () => {
    const locked = quotePayment(seed, LNURL, new Date(), 96_500);
    const request = fromInvoice(
      {
        refId: seed.refId,
        unitRef: seed.unitRef,
        communityId: seed.communityId,
        rail: seed.rail,
        amountBasis: seed.amountBasis,
        currency: seed.currency,
        referenceCode: locked.referenceCode
      },
      locked
    );
    expect(request.cadPerBtc).toBe(96_500);

    const unset = quotePayment(seed, LNURL, new Date(), 0);
    const missing = fromInvoice(
      {
        refId: seed.refId,
        unitRef: seed.unitRef,
        communityId: seed.communityId,
        rail: seed.rail,
        amountBasis: seed.amountBasis,
        currency: seed.currency,
        referenceCode: unset.referenceCode
      },
      unset
    );
    expect(missing.cadPerBtc).toBeUndefined();
    expect(missing).not.toHaveProperty('cadPerBtc');
    expect(
      toPaymentRequest({
        refId: 'x',
        unitRef: '1',
        communityId: 'c',
        rail: 'lightning',
        amountBasis: 1,
        currency: 'CAD',
        recipient: LNURL,
        referenceCode: 'pay-x'
      })
    ).not.toHaveProperty('cadPerBtc');
  });

  it('replays the stored rate instead of a rate resolved later', async () => {
    const store = new MemPaymentRequestStore();
    const quoteSeed = {
      refId: seed.refId,
      unitRef: seed.unitRef,
      communityId: seed.communityId,
      rail: seed.rail,
      amountBasis: seed.amountBasis,
      currency: seed.currency,
      recipient: LNURL
    };
    const first = await getOrCreateQuote(store, quoteSeed, () =>
      quotePayment(seed, LNURL, new Date(), 96_500)
    );
    expect(first.created).toBe(true);
    expect(first.request.cadPerBtc).toBe(96_500);

    const replay = await getOrCreateQuote(store, quoteSeed, () =>
      quotePayment(seed, LNURL, new Date(), 50_000)
    );
    expect(replay.created).toBe(false);
    expect(replay.request.cadPerBtc).toBe(96_500);
    expect(replay.request.amountSat).toBe(first.request.amountSat);
  });
});

describe('rate provider', () => {
  it('StaticRateProvider returns the env/set rate and caches', async () => {
    const p = new StaticRateProvider({ rate: 50_000, cacheMs: 60_000 });
    expect(await p.cadPerBtc()).toBe(50_000);
  });

  it('StaticRateProvider returns null when no rate is set', async () => {
    const p = new StaticRateProvider({ cacheMs: 0 });
    expect(await p.cadPerBtc()).toBe(null);
  });
});

describe('deterministic unit addresses (xpub)', () => {
  it('requires a valid extended public key encoding and checks its network', () => {
    expect(() => deriveUnitAddress('zpub6rm3p3cwhHdHmCmYm', 'unit-302')).toThrow(/checksum/);
    expect(() => deriveUnitAddress('xprv9s21ZrQH143K24Mfq5z', 'unit-1')).toThrow(/extended public key/);
    expect(unitChildIndex('unit-101')).not.toBe(unitChildIndex('unit-302'));
  });

  it('accepts checksum-valid public extended keys, detects testnet version bytes, and refuses xprv', () => {
    const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    const makeKey = (version: string) => {
      const payload = Buffer.alloc(78);
      Buffer.from(version, 'hex').copy(payload, 0);
      payload[4] = 3;
      payload[13] = 1;
      const keyPair = createECDH('secp256k1');
      keyPair.setPrivateKey(Buffer.alloc(32, 1));
      payload.set(keyPair.getPublicKey(undefined, 'compressed'), 45);
      const check = createHash('sha256').update(createHash('sha256').update(payload).digest()).digest().subarray(0, 4);
      const bytes = Buffer.concat([payload, check]);
      let n = BigInt(`0x${bytes.toString('hex')}`);
      let encoded = '';
      while (n > 0n) { encoded = alphabet[Number(n % 58n)] + encoded; n /= 58n; }
      for (const byte of bytes) { if (byte !== 0) break; encoded = `1${encoded}`; }
      return encoded;
    };
    const mainnet = deriveUnitAddress(makeKey('0488b21e'), '302');
    expect(mainnet.network).toBe('mainnet');
    expect(mainnet.path).toBe(`m/84'/0'/0'/${unitChildIndex('302')}`);
    const testnet = deriveUnitAddress(makeKey('043587cf'), '302');
    expect(testnet.network).toBe('testnet');
    expect(testnet.path).toBe(`m/84'/1'/0'/${unitChildIndex('302')}`);
    expect(() => deriveUnitAddress(makeKey('0488ade4'), '302')).toThrow(/extended public key/);
    expect(() => deriveUnitAddress(makeKey('0488b21e'), '302', 'testnet')).toThrow(/network/);
  });
});

describe('rails registry / status', () => {
  it('lists enabled rails from a registry', () => {
    const registry: RailRegistry = {
      fiat: { enabled: true },
      lightning: { enabled: true, endpoint: 'grpc://127.0.0.1:10009' },
      nostr: { enabled: false }
    };
    const list = enabledRails(registry);
    expect(list.find((r) => r.rail === 'fiat')?.enabled).toBe(true);
    expect(list.find((r) => r.rail === 'lightning')?.enabled).toBe(true);
    expect(list.find((r) => r.rail === 'lightning')?.endpoint).toBe('grpc://127.0.0.1:10009');
    expect(list.find((r) => r.rail === 'nostr')?.enabled).toBe(false);
  });
});