<script lang="ts">
  /** CAD/BTC rate with a sample path.
   *  The path is drawn only for the sample figure, and its last point is that
   *  figure. A host rate shows the number and the time it arrived — not a
   *  made-up history with a live badge. */
  import { onMount } from 'svelte';
  import { copy, formatCurrency, locale } from '$lib/i18n';
  import { cadRate, ensureCadRate, sampleRatePath } from '$lib/api/cad-rate';
  import Sparkline from './Sparkline.svelte';
  import Icon from './Icon.svelte';

  type ShownRateSource = 'sample' | 'loading' | 'host' | 'unavailable' | 'market';

  /** `market` may land before this worktree's CadRateSource lists it. */
  function shownSource(source: string): ShownRateSource {
    if (source === 'host' || source === 'loading' || source === 'unavailable' || source === 'market') return source;
    return 'sample';
  }

  onMount(() => ensureCadRate());

  const snapshot = $derived($cadRate);
  const source = $derived(shownSource(snapshot.source));
  const history = $derived(source === 'sample' ? sampleRatePath(snapshot.cadPerBtc) : []);
</script>

<div class="glass-card w-full rounded-2xl p-6">
  <div class="flex items-start justify-between gap-3">
    <div>
      <h3 class="font-bold text-slate-800 flex flex-wrap items-center gap-2">
        <Icon name="chart" class="h-4 w-4 text-bitcoin" /> {$copy.rateTitle}
        {#if source === 'host'}
          <span class="rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-bold text-success uppercase">{$copy.liveLabel}</span>
        {:else if source === 'market'}
          <span class="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-slate-500 uppercase">{$copy.rateMarket}</span>
        {:else if source === 'unavailable'}
          <span class="rounded-full bg-warning/10 px-2 py-0.5 text-[10px] font-bold text-warning uppercase">{$copy.rateUnavailable}</span>
        {:else if source !== 'loading'}
          <span class="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-slate-500 uppercase">{$copy.rateSample}</span>
        {/if}
      </h3>
    </div>
    <p class="text-xs text-slate-400">
      {#if snapshot.asOf}
        {$copy.rateUpdated} {snapshot.asOf.toLocaleTimeString($locale === 'en' ? 'en-CA' : $locale, { hour: '2-digit', minute: '2-digit' })}
      {:else}
        {$copy.rateSample}
      {/if}
    </p>
  </div>
  <p class="mt-3 text-3xl font-black text-bitcoin">{formatCurrency(snapshot.cadPerBtc, $locale, { maximumFractionDigits: 0 })}</p>
  <p class="text-[10px] font-bold uppercase tracking-wide text-slate-400">{$copy.ratePair}</p>
  {#if source === 'market'}
    <p class="mt-3 text-[11px] text-slate-400">{$copy.rateMarketNote}</p>
  {:else if history.length > 1}
    <div class="mt-3">
      <Sparkline values={history} height={40} />
      <p class="mt-1 text-[11px] text-slate-400">{$copy.rateSamplePath}</p>
    </div>
  {/if}
</div>
