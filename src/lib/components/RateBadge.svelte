<script lang="ts">
  /** Compact host-rate pill. Stays off the page in sample mode, so a demo
   *  figure is not dressed up as a quote. */
  import { onMount } from 'svelte';
  import { copy, formatCurrency, locale } from '$lib/i18n';
  import { cadRate, ensureCadRate } from '$lib/api/cad-rate';
  import Icon from './Icon.svelte';

  onMount(() => ensureCadRate());

  const snapshot = $derived($cadRate);
</script>

{#if snapshot.source === 'host' && snapshot.asOf}
  <span class="inline-flex items-center gap-1.5 rounded-full border border-bitcoin/25 bg-bitcoin/10 px-3 py-1.5 text-xs font-bold text-bitcoin" title="{$copy.rateUpdated} {snapshot.asOf.toLocaleString($locale)}">
    <Icon name="bitcoin" class="h-3 w-3" />
    {formatCurrency(snapshot.cadPerBtc, $locale, { maximumFractionDigits: 0 })}
    <span class="font-semibold text-bitcoin/70">· {$copy.railsAsOf} {snapshot.asOf.toLocaleTimeString($locale, { hour: '2-digit', minute: '2-digit' })}</span>
  </span>
{/if}
