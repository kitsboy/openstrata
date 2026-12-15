<script lang="ts">
  /** Sovereign rails panel: enabled rails and the shared CAD/BTC rate.
   *  One store (cad-rate) feeds every rate tile, so this panel cannot
   *  disagree with the sparkline. */
  import { onMount } from 'svelte';
  import { copy, fill, formatCurrency, locale } from '$lib/i18n';
  import { DEMO_RAILS, cadRate, ensureCadRate } from '$lib/api/cad-rate';
  import Icon from './Icon.svelte';
  import Skeleton from './Skeleton.svelte';

  const RAIL_META: Record<string, { label: string; icon: 'coins' | 'bitcoin' | 'lightning' | 'shield' | 'rss' }> = {
    fiat: { label: 'Fiat', icon: 'coins' },
    onchain: { label: 'Bitcoin', icon: 'bitcoin' },
    lightning: { label: 'Lightning', icon: 'lightning' },
    liquid: { label: 'Liquid', icon: 'coins' },
    paynym_bip47: { label: 'PayNym', icon: 'shield' },
    nostr: { label: 'Nostr', icon: 'rss' }
  };

  onMount(() => ensureCadRate());

  const snapshot = $derived($cadRate);
  const loading = $derived(snapshot.source === 'loading');
  const railMap = $derived(snapshot.rails ?? DEMO_RAILS);
  const enabled = $derived(Object.entries(railMap).filter(([, rail]) => rail.enabled));
  const disabledNames = $derived(
    Object.entries(railMap)
      .filter(([, rail]) => !rail.enabled)
      .map(([key]) => RAIL_META[key]?.label ?? key)
      .join(', ')
  );
</script>

<section class="glass-card w-full rounded-2xl p-6">
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div>
      <h3 class="font-bold text-slate-800 flex items-center gap-2">
        <Icon name="bitcoin" class="h-4 w-4 text-bitcoin" /> {$copy.railsTitle}
        {#if snapshot.source === 'host'}
          <span class="rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-bold text-success uppercase">{$copy.liveLabel}</span>
        {:else if snapshot.source === 'sample'}
          <span class="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-slate-500 uppercase">{$copy.rateSample}</span>
        {:else if snapshot.source === 'unavailable'}
          <span class="rounded-full bg-warning/10 px-2 py-0.5 text-[10px] font-bold text-warning uppercase">{$copy.rateUnavailable}</span>
        {/if}
      </h3>
      <p class="mt-1 text-sm text-slate-500">{$copy.railsHint}</p>
    </div>
  </div>

  <div class="mt-4">
    {#if loading}
      <div class="space-y-2"><Skeleton height="40px" /><Skeleton height="28px" /></div>
    {:else}
      <div class="rounded-xl border border-bitcoin/20 bg-bitcoin/5 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="flex items-center gap-2 text-sm font-bold text-slate-800"><Icon name="chart" class="h-4 w-4 text-bitcoin" /> {$copy.rateTitle}</span>
          <span class="text-lg font-bold text-bitcoin">{formatCurrency(snapshot.cadPerBtc, $locale, { maximumFractionDigits: 0 })}</span>
          <span class="text-[10px] font-bold text-slate-400 uppercase">
            {#if snapshot.asOf}
              {$copy.railsAsOf} {snapshot.asOf.toLocaleTimeString($locale, { hour: '2-digit', minute: '2-digit' })}
            {:else}
              {$copy.rateSample}
            {/if}
          </span>
        </div>
      </div>

      <div class="mt-3 flex flex-wrap gap-2">
        {#each enabled as [key]}
          <span class="flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1 text-xs font-bold text-success">
            <Icon name={RAIL_META[key]?.icon ?? 'coins'} class="h-3 w-3" />{RAIL_META[key]?.label ?? key}
          </span>
        {/each}
      </div>

      {#if snapshot.source === 'host' && disabledNames}
        <p class="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
          <Icon name="alert" class="h-3 w-3 shrink-0" />
          {fill($copy.railsOff, { names: disabledNames })}
        </p>
      {:else if snapshot.source === 'unavailable'}
        <p class="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
          <Icon name="alert" class="h-3 w-3 shrink-0" />
          {$copy.rateUnavailable}
        </p>
      {:else if snapshot.source === 'sample'}
        <p class="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
          <Icon name="alert" class="h-3 w-3 shrink-0" />
          {$copy.railsSampleNote}
        </p>
      {/if}
    {/if}
  </div>
</section>
