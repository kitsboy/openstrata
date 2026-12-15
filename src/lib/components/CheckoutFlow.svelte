<script lang="ts">
  /** Pay-fees checkout (#1) — pick a unit, quote any rail, confirm, get a
   *  receipt with txid + sats + locked rate + Satohash stamp (#13).
   *  Live when signed in; a labeled simulation otherwise. */
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import { copy, formatCurrency, locale } from '$lib/i18n';
  import { auth } from '$lib/api/auth';
  import { cadRate, ensureCadRate } from '$lib/api/cad-rate';
  import { DEMO_CAD_PER_BTC } from '$lib/api/rails';
  import { fetchUnits, type ApiUnit } from '$lib/api/units';
  import { quotePayment, confirmPayment, type PaymentQuote, type Rail } from '$lib/api/payments';
  import Icon from './Icon.svelte';
  import Skeleton from './Skeleton.svelte';
  import QrPay from './QrPay.svelte';

  let liveUnits = $state<ApiUnit[] | null>(null);
  let unitRef = $state('101');
  let amountBasis = $state(35000); // $350.00
  let rail = $state<Rail>('fiat');
  let quote = $state<PaymentQuote | null>(null);
  let busy = $state(false);
  let error = $state('');
  let confirmed = $state<{ seq: number; referenceCode: string } | null>(null);
  let copied = $state(false);
  /** Rate locked when the quote was made. Null until then, so the form shows the shared tile. */
  let quotedRate = $state<number | null>(null);
  /** Label locked with the quote. A server echo is a host rate. Market is not host. */
  let quotedKind = $state<'host' | 'market' | 'sample' | null>(null);

  function rateKind(source: string): 'host' | 'market' | 'sample' {
    if (source === 'host') return 'host';
    if (source === 'market') return 'market';
    return 'sample';
  }

  const rails = $derived([
    { id: 'fiat' as const, label: $copy.checkoutRailFiat, icon: 'coins' as const },
    { id: 'onchain' as const, label: $copy.checkoutRailOnchain, icon: 'bitcoin' as const },
    { id: 'lightning' as const, label: $copy.checkoutRailLnurl, icon: 'lightning' as const }
  ]);

  onMount(() => {
    ensureCadRate();
    const unsubscribe = auth.subscribe((session) => {
      if (session.status === 'signed-in') {
        fetchUnits().then((u) => {
          liveUnits = u;
          if (u.length) unitRef = u[0]!.unitRef;
        }).catch(() => {});
      } else {
        liveUnits = null;
      }
    });
    return unsubscribe;
  });

  const unitList = $derived(liveUnits ?? [
    { unitRef: '101', occupancy: 'occupied' },
    { unitRef: '102', occupancy: 'occupied' },
    { unitRef: '201', occupancy: 'vacant' },
    { unitRef: '202', occupancy: 'occupied' },
    { unitRef: '301', occupancy: 'occupied' },
    { unitRef: '302', occupancy: 'short-term' }
  ] as ApiUnit[]);

  const recipient = $derived(
    rail === 'onchain' ? 'bc1qdemo0nstrata0xpub00000000000000000000' :
    rail === 'lightning' ? 'lnurl1dp68gurn8ghj7urp0yh8getnw3hx2un9ve5k7mn9wf5k2um0vd5k2mn0wd5k2mm' :
    'Operating Fund — Interac'
  );

  /**
   * The label this payment is filed under.
   *
   * A live quote carries the backend's own per-site label untouched — the whole
   * point of it is that the wallet and the node record the same string, so the
   * client must never compose one. The demo builds the same *shape* locally so a
   * visitor still sees how a payment is named; the site prefix is the backend's
   * (`backend/src/rails/receive-label.ts`).
   */
  const demoLabel = $derived(`OST demo U${unitRef.replace(/^(unit|u)[-_]?/i, '') || 'x'} demo`);
  const receiveLabel = $derived(quote?.receiveLabel ?? demoLabel);

  const shownRate = $derived(quotedRate ?? ($cadRate.cadPerBtc > 0 ? $cadRate.cadPerBtc : DEMO_CAD_PER_BTC));
  const shownKind = $derived(quotedKind ?? rateKind($cadRate.source));

  async function requestQuote() {
    error = '';
    busy = true;
    const snap = get(cadRate);
    quotedRate = snap.cadPerBtc > 0 ? snap.cadPerBtc : DEMO_CAD_PER_BTC;
    quotedKind = rateKind(snap.source);
    try {
      const res = await quotePayment({
        rail, refId: `fees-${Date.now()}`, unitRef, amountBasis,
        currency: 'CAD', recipient
      });
      quote = res.invoice;
      // Those sats came from the host, so the figure beside them is the host's
      // rate — not the client lock taken before the request.
      if (typeof res.invoice.cadPerBtc === 'number' && res.invoice.cadPerBtc > 0) {
        quotedRate = res.invoice.cadPerBtc;
        quotedKind = 'host';
      }
    } catch {
      // Honest demo quote — same shape the backend returns (idempotent code,
      // locked sats), clearly a simulation until a host is connected.
      quote = {
        rail,
        referenceCode: `demo-${Date.now().toString(36)}`,
        recipient,
        invoice: rail === 'lightning'
          ? `lnurl1dp68gurn8ghj7urp0yh8getnw3hx2un9ve5k7mn9wf5k2um0vd5k2mn0wd5k2mm`
          : rail === 'onchain' ? recipient : undefined,
        amountSat: Math.round((amountBasis / (quotedRate ?? DEMO_CAD_PER_BTC)) * 100_000_000),
        receiveLabel: demoLabel,
        status: 'demo',
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString()
      };
    }
    busy = false;
  }

  async function doConfirm() {
    if (!quote) return;
    error = '';
    busy = true;
    try {
      const res = await confirmPayment(quote.referenceCode);
      confirmed = { seq: res.seq, referenceCode: res.referenceCode };
    } catch (err) {
      error = err instanceof Error ? err.message : 'Request failed';
    }
    busy = false;
  }

  function reset() {
    quote = null;
    confirmed = null;
    copied = false;
    quotedRate = null;
    quotedKind = null;
  }

  async function copyInvoice() {
    if (!quote) return;
    try {
      await navigator.clipboard.writeText(quote.invoice ?? quote.referenceCode);
      copied = true;
      setTimeout(() => (copied = false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  }

  const sats = $derived(quote?.amountSat ?? Math.round((amountBasis / shownRate) * 100_000_000));
</script>

<section class="glass-card rounded-2xl p-6">
  <div class="flex items-start justify-between gap-3">
    <div>
      <h3 class="font-bold text-slate-800 flex items-center gap-2">
        <Icon name="dollar" class="h-4 w-4 text-brand-600" /> {$copy.checkoutTitle}
        {#if liveUnits}<span class="rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-bold text-success uppercase">{$copy.liveLabel}</span>{/if}
      </h3>
      <p class="mt-1 text-sm text-slate-500">{$copy.checkoutHint}</p>
      <p class="mt-2 text-xs font-semibold text-slate-500">
        {shownKind === 'host' ? $copy.checkoutRateHost : shownKind === 'market' ? $copy.rateMarket : $copy.checkoutRateSample}
        · {formatCurrency(shownRate, $locale, { maximumFractionDigits: 0 })}
      </p>
    </div>
  </div>

  {#if confirmed && quote}
    <div class="mt-4 rounded-xl border border-success/30 bg-success/5 p-4">
      <div class="flex items-center gap-2 text-success">
        <Icon name="check" class="h-4 w-4" /><strong>{$copy.checkoutPaid}</strong>
      </div>
      <dl class="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div><dt class="text-[10px] font-bold text-slate-400 uppercase">{$copy.receiptTxid}</dt><dd class="truncate font-mono text-xs font-semibold text-slate-700">{$copy.unitLabel} {unitRef}</dd></div>
        <div><dt class="text-[10px] font-bold text-slate-400 uppercase">{$copy.checkoutAmount}</dt><dd class="font-bold text-slate-800">{formatCurrency(amountBasis / 100, $locale)}</dd></div>
        <div><dt class="text-[10px] font-bold text-slate-400 uppercase">{$copy.receiptSats}</dt><dd class="font-bold text-bitcoin">{sats.toLocaleString()} sats</dd></div>
        <div><dt class="text-[10px] font-bold text-slate-400 uppercase">{$copy.receiptRate}</dt><dd class="font-semibold text-slate-700">{formatCurrency(shownRate, $locale, { maximumFractionDigits: 0 })} <span class="text-[10px] font-bold uppercase text-slate-400">{shownKind === 'host' ? $copy.checkoutRateHost : shownKind === 'market' ? $copy.rateMarket : $copy.checkoutRateSample}</span></dd></div>
      </dl>
      <div class="mt-3 flex flex-wrap items-center gap-2">
        <code class="rounded-lg bg-surface-2 px-2 py-1 text-xs text-bc-blue">{confirmed.referenceCode}</code>
        <a class="flex items-center gap-1 text-xs font-bold text-bitcoin no-underline" href="https://satohash.io" target="_blank" rel="noopener noreferrer"><Icon name="shield" class="h-3 w-3" /> {$copy.receiptStamp}</a>
        <button class="ml-auto rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-bold text-white" onclick={reset}>{$copy.continue}</button>
      </div>
    </div>
  {:else}
    <div class="mt-4 grid gap-3 sm:grid-cols-2">
      <label class="block">
        <span class="text-[10px] font-bold text-slate-400 uppercase">{$copy.unitLabel}</span>
        <select bind:value={unitRef} class="mt-1 w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm font-semibold text-slate-800">
          {#each unitList as u}<option value={u.unitRef}>{$copy.unitLabel} {u.unitRef}</option>{/each}
        </select>
      </label>
      <label class="block">
        <span class="text-[10px] font-bold text-slate-400 uppercase">{$copy.checkoutAmount}</span>
        <input type="number" min="0" step="0.01" bind:value={amountBasis} class="mt-1 w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm font-semibold text-slate-800" />
      </label>
    </div>

    <div class="mt-3">
      <span class="text-[10px] font-bold text-slate-400 uppercase">{$copy.checkoutRail}</span>
      <div class="mt-1 flex flex-wrap gap-2">
        {#each rails as r}
          <button
            class="flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold transition-all {rail === r.id ? 'border-bitcoin/40 bg-bitcoin/10 text-bitcoin' : 'border-border bg-surface-2 text-slate-600 hover:border-brand-200'}"
            onclick={() => { rail = r.id; reset(); }}
          ><Icon name={r.icon} class="h-3.5 w-3.5" />{r.label}</button>
        {/each}
      </div>
    </div>

    {#if quote}
      <div class="mt-4 rounded-xl border border-brand-200 bg-brand-50 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-[10px] font-bold text-brand-600 uppercase">{quote.rail} · {quote.status}</p>
            <code class="mt-1 block max-w-full truncate rounded-lg bg-surface-2 px-2 py-1 text-xs text-slate-700">{quote.invoice ?? quote.referenceCode}</code>
            <div class="mt-2">
              <span class="text-[10px] font-bold uppercase text-brand-600">{$copy.checkoutLabelTitle}</span>
              <code class="mt-0.5 block max-w-full truncate rounded-lg border border-brand-100 bg-surface-2 px-2 py-1 font-mono text-xs font-semibold text-slate-800">{receiveLabel}</code>
              <p class="mt-1 text-[11px] leading-snug text-slate-500">{$copy.checkoutLabelHint}</p>
            </div>
            <p class="mt-1 text-xs text-slate-500">{quote.fiatLockedBasis ? formatCurrency(quote.fiatLockedBasis / 100, $locale) : ''} · {$copy.receiptSats}: {sats.toLocaleString()} · {$copy.checkoutQuoteHint}</p>
          </div>
          <div class="flex gap-2">
            <button class="rounded-lg border border-brand-200 bg-surface-2 px-3 py-1.5 text-xs font-bold text-slate-700" onclick={copyInvoice}>{copied ? $copy.walletCopied : $copy.receiptCopy}</button>
            <button class="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-bold text-white" onclick={doConfirm} disabled={busy}>{busy ? '…' : $copy.checkoutConfirm}</button>
          </div>
        </div>
        {#if rail === 'lightning' || rail === 'onchain'}
          <div class="mt-4 border-t border-brand-100 pt-4">
            <QrPay payload={quote.invoice ?? quote.referenceCode} rail={rail === 'onchain' ? 'onchain' : 'lightning'} />
          </div>
        {/if}
      </div>
    {:else}
      <button class="mt-4 rounded-xl bg-bitcoin px-4 py-2.5 text-sm font-bold text-white transition-all hover:bg-bitcoin/90 disabled:opacity-50" onclick={requestQuote} disabled={busy}>
        {busy ? '…' : $copy.checkoutGetQuote}
      </button>
    {/if}

    {#if error}<p class="mt-3 text-xs font-semibold text-danger" role="alert"><Icon name="alert" class="h-3 w-3 inline" /> {error}</p>{/if}
  {/if}
</section>
