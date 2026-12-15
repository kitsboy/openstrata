<script lang="ts">
  import '../app.css';
  import { navGroups, navItems, socialLinks, isNavGroup } from '$lib/nav';
  import { page } from '$app/stores';
  import { jurisdictions } from '$lib/data';
  import Icon from '$lib/components/Icon.svelte';
  import BrandMark from '$lib/components/BrandMark.svelte';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import JobsDropdown from '$lib/components/JobsDropdown.svelte';
  import DonateModal from '$lib/components/DonateModal.svelte';
  import LanguageSwitcher from '$lib/components/LanguageSwitcher.svelte';
  import SearchModal from '$lib/components/SearchModal.svelte';
  import BackToTop from '$lib/components/BackToTop.svelte';
  import NavMenu from '$lib/components/NavMenu.svelte';
  import PwaChrome from '$lib/components/PwaChrome.svelte';
  import PayRail from '$lib/components/PayRail.svelte';
  import { copy } from '$lib/i18n';
  import { theme, toggleTheme } from '$lib/theme';
  import { browser } from '$app/environment';
  import { bootstrap, startSessionKeepAlive } from '$lib/api/auth';
  import { onMount } from 'svelte';
  import { onNavigate } from '$app/navigation';
  import packageJson from '../../package.json';

  let { children } = $props();

  // Register the PWA service worker. `browser` keeps this out of SSR/prerender:
  // Node 20 (Cloudflare Pages) has no global `navigator`, so an unguarded check
  // crashes the production build during prerendering.
  if (browser && import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* offline caching is progressive enhancement */
    });
  }
  // Restore the backend session once, client-side. When no API base URL is
  // configured (or the host is unreachable), the auth store settles into demo
  // mode and every widget keeps showing curated sample data.
  onMount(() => {
    bootstrap();
    document.documentElement.dataset.appReady = 'true';
    // Renew the access token a minute before it expires. Without this a session
    // that began before lunch simply stops working mid-afternoon, and the next
    // click lands on a sign-in screen with unsaved work behind it.
    const stopKeepAlive = startSessionKeepAlive();
    return () => {
      stopKeepAlive();
      delete document.documentElement.dataset.appReady;
    };
  });

  // Route view transitions: fade + 4px slide between pages when the browser
  // supports the View Transitions API and the user hasn't opted out of motion.
  onNavigate((navigation) => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduced || navigation.type === 'popstate') return;
    return new Promise((resolve) => {
      document.startViewTransition(async () => {
        resolve();
        await navigation.complete;
      });
    });
  });

  const currentYear = new Date().getFullYear();
  const appVersion = packageJson.version;

  // The flat nav stays the breadcrumb source. The footer splits it so the
  // product column matches the home footer and the four columns end together.
  const footerResourceHrefs = ['/docs', '/about', '/pitch', '/roadmap'] as const;
  const footerSkip = new Set<string>([
    '/',
    '/units',
    '/accounting',
    '/pay',
    '/tax',
    '/calendar',
    '/meetings',
    ...footerResourceHrefs
  ]);
  const footerResourceLinks = footerResourceHrefs.flatMap((href) => {
    const item = navItems.find((entry) => entry.href === href);
    return item ? [item] : [];
  });
  const footerMore = navItems.filter((item) => !footerSkip.has(item.href));

  /** Active state for a top-level link, including its nested routes. */
  function isCurrent(href: string) {
    const path = $page.url.pathname;
    return href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
  }
  let donateOpen = $state(false);
  let mobileNavOpen = $state(false);
  let selectedJurisdiction = $state('BC');
  let searchOpen = $state(false);

  // Cmd/Ctrl+K opens the site search from anywhere.
  $effect(() => {
    function onKeydown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchOpen = true;
      }
      if (event.key === 'Escape') { searchOpen = false; mobileNavOpen = false; }
    }
    const openSearch = () => { searchOpen = true; };
    window.addEventListener('keydown', onKeydown);
    window.addEventListener('openstrata:open-search', openSearch);
    return () => {
      window.removeEventListener('keydown', onKeydown);
      window.removeEventListener('openstrata:open-search', openSearch);
    };
  });
</script>

<svelte:head>
  <meta name="openstrata-version" content={appVersion} />    <meta name="description" content={$copy.homeMetaDescription} />
    <link rel="manifest" href="/manifest.webmanifest" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="OpenStrata" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
</svelte:head>

<PwaChrome />

{#if $page.url.pathname === '/'}
  {@render children()}
{:else}
<div class="flex min-h-screen flex-col mesh-bg">
  <a class="skip-link" href="#main-content">{$copy.skipToContent}</a>
  <header class="no-print sticky top-0 z-50 min-w-0 border-b border-border bg-surface-2/80 backdrop-blur-md">
    <nav class="mx-auto flex max-w-7xl items-center justify-between px-6 py-3.5">
      <a href="/" class="flex items-center gap-3 no-underline group shrink-0">
        <BrandMark size={28} />
        <div>
          <span class="block text-lg font-bold tracking-tight text-slate-800 group-hover:text-brand-700 transition-colors">OpenStrata</span>
          <span class="block text-[10px] font-medium uppercase tracking-widest text-brand-600/70">Community operations · v{appVersion}</span>
        </div>
      </a>

      <!-- Four inline destinations plus two grouped menus. Twelve flat links
           plus the actions cluster need ~1490px inside a 1232px bar, so the
           strip scrolled internally on every ordinary laptop and hid half the
           site behind a scrollbar nobody notices. Grouping brings the six
           top-level items down to ~500px; the strip starts at `xl` (1280px),
           below which the grouped drawer and the floating bottom dock carry
           navigation instead of a bar that clips its own edges. -->
      <div class="hidden xl:flex flex-1 min-w-0 items-center justify-center gap-0.5">
        {#each navGroups as entry (isNavGroup(entry) ? entry.label : entry.href)}
          {#if isNavGroup(entry)}
            <NavMenu label={entry.label} items={entry.items} align={entry.align ?? 'left'} />
          {:else}
            <a href={entry.href} class="rounded-lg px-2.5 py-2 text-[13px] font-semibold no-underline whitespace-nowrap transition-colors {isCurrent(entry.href) ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50 hover:text-brand-600'}">{entry.label}</a>
          {/if}
        {/each}
      </div>

      <div class="flex items-center gap-3 shrink-0">
        <button class="hidden sm:flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors" onclick={() => (searchOpen = true)} title={$copy.search}>
          <Icon name="search" class="h-3.5 w-3.5" /><span class="sr-only">{$copy.search}</span> <kbd class="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-slate-400">⌘K</kbd>
        </button>
        <button class="flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors" onclick={toggleTheme} aria-label={$copy.toggleTheme} title={$copy.toggleTheme}>
          {#if $theme === 'dark'}<Icon name="sun" class="h-4 w-4" />{:else}<Icon name="moon" class="h-4 w-4" />{/if}
        </button>
        <select bind:value={selectedJurisdiction} class="hidden xl:block rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs font-semibold text-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-300" aria-label={$copy.jurisdiction}>
          {#each jurisdictions as j}
            <option value={j.code} disabled={!j.active}>{j.flag} {j.code}{!j.active ? ' (soon)' : ''}</option>
          {/each}
        </select>
        <LanguageSwitcher />
        <button class="hidden sm:flex items-center gap-1.5 rounded-lg bg-bitcoin/10 px-3.5 py-2 text-sm font-semibold text-bitcoin hover:bg-bitcoin/20 transition-colors" onclick={() => (donateOpen = true)}>
          <Icon name="lightning" class="h-4 w-4" /> {$copy.donate}
        </button>
        <button class="xl:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100" onclick={() => (mobileNavOpen = !mobileNavOpen)} aria-label={$copy.menu} aria-expanded={mobileNavOpen}>
          {#if mobileNavOpen}<Icon name="close" class="h-4 w-4" />{:else}<Icon name="menu" class="h-4 w-4" />{/if}
        </button>
      </div>
    </nav>

    {#if mobileNavOpen}
      <!-- Mirrors the desktop grouping so the two never teach different
           structures, and scrolls internally because it is now taller than a
           short phone viewport. -->
      <div class="xl:hidden max-h-[calc(100vh-4.5rem)] overflow-y-auto border-t border-border bg-surface-2 px-6 py-4 space-y-1">
        {#each navGroups as entry (isNavGroup(entry) ? entry.label : entry.href)}
          {#if isNavGroup(entry)}
            <p class="pt-4 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">{entry.label}</p>
            {#each entry.items as item (item.href)}
              <a href={item.href} class="block rounded-lg px-4 py-2.5 text-sm font-medium no-underline {isCurrent(item.href) ? 'bg-brand-50 text-brand-700' : 'text-slate-600'}" onclick={() => (mobileNavOpen = false)}>{item.label}</a>
            {/each}
          {:else}
            <a href={entry.href} class="block rounded-lg px-4 py-2.5 text-sm font-medium no-underline {isCurrent(entry.href) ? 'bg-brand-50 text-brand-700' : 'text-slate-600'}" onclick={() => (mobileNavOpen = false)}>{entry.label}</a>
          {/if}
        {/each}
        <div class="mt-4"><LanguageSwitcher /></div>
        <button class="w-full mt-2 flex items-center justify-center gap-2 rounded-lg bg-bitcoin/10 px-4 py-2.5 text-sm font-semibold text-bitcoin" onclick={() => { donateOpen = true; mobileNavOpen = false; }}><Icon name="lightning" class="h-4 w-4" /> {$copy.donate} BTC/LN</button>
      </div>
    {/if}
    <PayRail />
  </header>

  <main id="main-content" class="flex-1">
    <Breadcrumbs />
    {@render children()}
  </main>

  <BackToTop />

  <!-- Mobile bottom nav — the dashboard's floating dock, reused on every page
       so the marketing site never dead-ends on phones. -->
  <nav class="marketing-mobile-nav" aria-label={$copy.mobileNavigation}>
    <a href="/" class:active={String($page.url.pathname) === '/'} class="no-underline"><Icon name="home" class="h-4 w-4" /><span>{$copy.overview}</span></a>
    <a href="/tools" class:active={$page.url.pathname === '/tools'} class="no-underline"><Icon name="building" class="h-4 w-4" /><span>{$copy.buildings}</span></a>
    <a href="/legal" class:active={$page.url.pathname === '/legal'} class="no-underline"><Icon name="scale" class="h-4 w-4" /><span>{$copy.legal}</span></a>
    <button onclick={() => (mobileNavOpen = !mobileNavOpen)} aria-label={$copy.menu} aria-expanded={mobileNavOpen}><Icon name="menu" class="h-4 w-4" /><span>{$copy.menu}</span></button>
  </nav>

  <footer class="no-print border-t border-border bg-surface-2">
    <div class="mx-auto max-w-[1120px] px-5 py-8 sm:px-6">
      <div class="grid gap-8 sm:grid-cols-2 lg:grid-cols-12 lg:gap-10">
        <div class="lg:col-span-3">
          <div class="mb-3 flex items-center gap-2.5"><BrandMark size={22} /><span class="text-[15px] font-bold tracking-tight text-slate-800">OpenStrata</span></div>
          <p class="max-w-xs text-[13px] leading-relaxed text-slate-500">{$copy.footerTag}</p>
          <div class="mt-4 flex items-center gap-2">{#each socialLinks as link}<a href={link.href} class="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-slate-500 no-underline transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-600" target={link.href.startsWith('http') ? '_blank' : undefined} rel={link.href.startsWith('http') ? 'noopener noreferrer' : undefined} aria-label={link.label} title={link.label}><Icon name={link.icon} class="h-3.5 w-3.5" /></a>{/each}</div>
        </div>
        <div class="lg:col-span-3">
          <h3 class="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{$copy.product}</h3>
          <ul class="space-y-1.5">
            <li><a href="/" class="text-[13px] leading-snug text-slate-600 no-underline transition-colors hover:text-brand-600">{$copy.overview}</a></li>
            <li><a href="/units" class="text-[13px] leading-snug text-slate-600 no-underline transition-colors hover:text-brand-600">{$copy.navUnits}</a></li>
            <li><a href="/accounting" class="text-[13px] leading-snug text-slate-600 no-underline transition-colors hover:text-brand-600">{$copy.navAccounting}</a></li>
            <li><a href="/pay" class="text-[13px] leading-snug text-slate-600 no-underline transition-colors hover:text-brand-600">{$copy.navPay}</a></li>
            <li><a href="/tax" class="text-[13px] leading-snug text-slate-600 no-underline transition-colors hover:text-brand-600">{$copy.navTaxCra}</a></li>
            <li><a href="/calendar" class="text-[13px] leading-snug text-slate-600 no-underline transition-colors hover:text-brand-600">{$copy.navCalendar}</a></li>
            <li><a href="/meetings" class="text-[13px] leading-snug text-slate-600 no-underline transition-colors hover:text-brand-600">{$copy.navMeetings}</a></li>
          </ul>
        </div>
        <div class="lg:col-span-3">
          <h3 class="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{$copy.jurisdiction}</h3>
          <ul class="space-y-1.5">{#each jurisdictions as j}<li class="flex items-center gap-2 text-[13px] leading-snug {j.active ? 'text-slate-600' : 'text-slate-500'}"><span aria-hidden="true">{j.flag}</span><span>{j.name}</span>{#if j.active}<span class="rounded-full bg-success/10 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-success">{$copy.liveStatus}</span>{:else}<span class="rounded-full bg-surface px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-slate-500">{$copy.soonStatus}</span>{/if}</li>{/each}</ul>
        </div>
        <div class="lg:col-span-3">
          <h3 class="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{$copy.resources}</h3>
          <ul class="mb-3 space-y-1.5">{#each footerResourceLinks as item}<li><a href={item.href} class="text-[13px] leading-snug text-slate-600 no-underline transition-colors hover:text-brand-600">{item.label}</a></li>{/each}</ul>
          <div class="space-y-3">
            <JobsDropdown />
            <button class="flex w-full items-center justify-center gap-2 rounded-lg border border-bitcoin/30 bg-bitcoin/10 px-3 py-2 text-[13px] font-semibold text-bitcoin transition-colors hover:border-bitcoin/50" onclick={() => (donateOpen = true)}><Icon name="bitcoin" class="h-3.5 w-3.5" /><Icon name="lightning" class="h-3.5 w-3.5" /> {$copy.donate} BTC/LN</button>
            <a href="mailto:hello@giveabit.io" class="flex items-center gap-2 text-[13px] text-slate-600 no-underline transition-colors hover:text-brand-600"><Icon name="mail" class="h-3.5 w-3.5" /> hello@giveabit.io</a>
          </div>
        </div>
      </div>
      <nav class="mt-6 flex flex-wrap gap-x-4 gap-y-1.5" aria-label={$copy.resources}>
        {#each footerMore as item}<a href={item.href} class="text-[13px] leading-snug text-slate-600 no-underline transition-colors hover:text-brand-600">{item.label}</a>{/each}
      </nav>
      <div class="mt-6 flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
        <p class="text-[12px] leading-relaxed text-slate-500">&copy; {currentYear} Give A Bit · OpenStrata v{appVersion} · <a href="/privacy" class="no-underline transition-colors hover:text-brand-600">{$copy.privacy}</a> · <a href="/terms" class="no-underline transition-colors hover:text-brand-600">{$copy.terms}</a><br />{$copy.footerCookieNotice}</p>
        <p class="max-w-md text-[12px] leading-relaxed text-slate-500 sm:text-right">{$copy.bcFirstMvp} {$copy.legalDisclaimer}</p>
      </div>
    </div>
  </footer>
</div>
{/if}

<DonateModal bind:open={donateOpen} />
<SearchModal bind:open={searchOpen} />

