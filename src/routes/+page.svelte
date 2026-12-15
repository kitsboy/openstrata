<script lang="ts">
  import packageJson from '../../package.json';
  import { focusModal } from '$lib/focus-modal';
  import { copy, locale, formatCurrency, formatDate, formatNumber } from '$lib/i18n';
  import LanguageSwitcher from '$lib/components/LanguageSwitcher.svelte';
  import { auth, signOut } from '$lib/api/auth';
  import { fetchLedgerBalance, fetchLedgerSeries } from '$lib/api/ledger';
  import { theme, toggleTheme } from '$lib/theme';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { get } from 'svelte/store';
  import HostConnect from '$lib/components/HostConnect.svelte';
  import PayRail from '$lib/components/PayRail.svelte';
  import { books } from '$lib/demo/books';
  import { yearBook } from '$lib/demo/year';
  import YearSheet from '$lib/components/YearSheet.svelte';
  import { buildYearSheet } from '$lib/year-sheet';

  const appVersion = packageJson.version;
  const footerYear = new Date().getFullYear();

  /**
   * The compliance-health number the card and the gauge share. Both read the
   * same model (`$lib/health`), and the trend below the cards is that model run
   * at each of the last six month ends — one score, one place to check it.
   */
  // A Form K recorded on a lot's sheet reaches the score through this record.
  // Read after mount, so a prerendered page keeps the register's number and the
  // client picks up the filings the reader made on this device.
  let filedForms = $state<FiledForms>({});
  onMount(() => {
    filedForms = readFiledForms();
  });

  const health = $derived(healthNow(undefined, filedForms));
  const healthMonths = $derived(healthTrend(undefined, 6, filedForms));
  const healthDelta = $derived(healthMonths.at(-1)!.score - healthMonths[0].score);

  /**
   * The printed year reads the same six points the trend above it drew — the
   * sheet cannot print a score the gauge is not showing, and a Form K recorded on
   * a lot's sheet reaches both through the same records.
   */
  const monthLabel = (period: string) =>
    formatDate(`${period}-01`, $locale, { month: 'long', year: 'numeric' });
  const yearSheet = $derived(
    buildYearSheet({
      ...yearBook,
      health: {
        from: { label: monthLabel(healthMonths[0].period), score: healthMonths[0].score },
        to: {
          label: monthLabel(healthMonths.at(-1)!.period),
          score: healthMonths.at(-1)!.score
        }
      }
    })
  );


  // Sidebar navigation: key, i18n key, icon name (single SVG icon system).
  const navGroups = [
    { label: 'Workspace', items: [['overview', 'Overview', 'home'], ['buildings', 'Buildings', 'building'], ['governance', 'Governance', 'shield']] },
    { label: 'Run the building', items: [['operations', 'Operations', 'wrench'], ['finances', 'Finances', 'coins'], ['legal', 'Legal library', 'scale'], ['insights', 'Insights', 'chart']] }
  ] as const;

  // Every sidebar / footer nav item maps to a real page so links work end to end.
  const navTargets: Record<string, string> = {
    overview: '/',
    buildings: '/units',
    governance: '/compliance',
    operations: '/calendar',
    finances: '/accounting',
    legal: '/legal',
    insights: '/roadmap'
  };
  const isActive = (href: string) => $page.url.pathname === href;

  const buildings = [
    { name: 'Evergreen House', location: '4100 Cambie Street, Vancouver', units: '40 lots · 4 floors', health: 86, tone: 'amber', issue: 'T2 and T1044 are due today', glyph: 'EH', href: '/units' }
  ];

  const activities = [
    { icon: 'alert', tone: 'amber', title: 'T2 and T1044 are due today', meta: 'Evergreen House · year ended March 31, 2026', href: '/tax' },
    { icon: 'dollar', tone: 'blue', title: 'October fees are due tomorrow', meta: '3 lots already paid · late fee on the 5th', href: '/pay' },
    { icon: 'arrow-up-right', tone: 'purple', title: 'Form B for lot 201 is due October 5', meta: 'The lot is clear, so Form F can go with it', href: '/units?lot=201' },
    { icon: 'alert', tone: 'amber', title: 'Lot 207 is three months behind', meta: 'Lien vote is on the October 20 agenda', href: '/units?lot=207' }
  ] as const;

  import SatohashStatus from '$lib/components/SatohashStatus.svelte';
  import AuthModal from '$lib/components/AuthModal.svelte';
  import Icon from '$lib/components/Icon.svelte';
  import BrandMark from '$lib/components/BrandMark.svelte';
  import Sparkline from '$lib/components/Sparkline.svelte';
  import Tour from '$lib/components/Tour.svelte';
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
  import TaskList from '$lib/components/TaskList.svelte';
  import ResumeChip from '$lib/components/ResumeChip.svelte';
  import DemoBanner from '$lib/components/DemoBanner.svelte';
  import RailsStatus from '$lib/components/RailsStatus.svelte';
  import DeadlineCalendar from '$lib/components/DeadlineCalendar.svelte';
  import HealthScore from '$lib/components/HealthScore.svelte';
  import HealthTrend from '$lib/components/HealthTrend.svelte';
  import { healthNow, healthTrend } from '$lib/demo/health';
  import { readFiledForms, type FiledForms } from '$lib/form-k';
  import RateSparkline from '$lib/components/RateSparkline.svelte';
  import ChainViz from '$lib/components/ChainViz.svelte';
  import NotificationsFeed from '$lib/components/NotificationsFeed.svelte';
  import StartChoice from '$lib/components/StartChoice.svelte';
  import {
    clearStartPending,
    isStartPending,
    rememberStartChoice,
    type StartChoiceId
  } from '$lib/start';
  import { readSavedSearches, unsaveSearch, writeSavedSearches } from '$lib/saved-searches';
  import { accent, cycleAccent } from '$lib/theme';
  import { onMount } from 'svelte';

  let showMobileMenu = $state(false);
  let mobileViewport = $state(false);
  let menuOpener: HTMLElement | null = null;
  function openMobileMenu(event: MouseEvent) {
    menuOpener = event.currentTarget as HTMLElement;
    showMobileMenu = true;
  }
  function closeMobileMenu(restore = true) {
    showMobileMenu = false;
    if (restore && menuOpener?.isConnected) menuOpener.focus();
  }
  let showNewStrata = $state(false);
  let toast = $state('');
  let toastType = $state<'ok' | 'error'>('ok');
  let showTour = $state(false);
  /** True while the first-visit question is unanswered and hiding the dashboard. */
  let startPending = $state(false);
  let showSignOutConfirm = $state(false);
  let newStrataName = $state('');
  let newStrataError = $state('');
  let selectedBuilding = $state<typeof buildings[number] | null>(null);
  let notifications = $state<string[]>([]);
  let showNotifications = $state(false);
  let showAuth = $state(false);
  let showAuthMenu = $state(false);
  /** Device-local pinned queries, surfaced under the task list. */
  let saved = $state<string[]>([]);

  /**
   * Answer the first-visit question. `exploring` reveals the dashboard in place;
   * `setup` goes straight to the wizard. Either answer is remembered on this
   * device only, and the class hiding the dashboard comes off immediately, so
   * the swap has no flash and no navigation.
   */
  function chooseStart(choice: StartChoiceId) {
    rememberStartChoice(choice);
    clearStartPending();
    startPending = false;
    if (choice === 'setup') {
      goto('/tools/wizard');
      return;
    }
    // "Just looking" reveals the dashboard, so the tour can now point at it.
    try {
      showTour =
        localStorage.getItem('openstrata-tour-seen') !== '1' && !liveMode;
    } catch {
      /* storage unavailable — no tour */
    }
  }
  let crfBalance = $state<number | null>(null);
  let operatingBalance = $state<number | null>(null);
  let balancesLoading = $state(false);
  function openSearch() {
    window.dispatchEvent(new CustomEvent('openstrata:open-search'));
  }
  // Sparkline feeds: demo walk for signed-out visitors, live series when a
  // session resolves (skeleton + no demo flash in between).
  const demoSpark = [34, 36, 35, 39, 41, 40];
  let reserveSpark = $state<number[]>(demoSpark);
  let incomeSpark = $state<number[]>([12, 14, 13, 15, 16, 15]);
  let reserveSeriesReady = $state(false);
  let incomeSeriesReady = $state(false);

  const NOTIFICATIONS_KEY = 'openstrata-notifications';

  onMount(() => {
    const mobileMedia = window.matchMedia('(max-width: 900px)');
    const updateMobile = () => { mobileViewport = mobileMedia.matches; };
    updateMobile();
    mobileMedia.addEventListener('change', updateMobile);
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && showMobileMenu) { event.stopPropagation(); closeMobileMenu(); }
    };
    window.addEventListener('keydown', closeOnEscape);
    try {
      const saved = JSON.parse(localStorage.getItem(NOTIFICATIONS_KEY) ?? '[]');
      if (Array.isArray(saved)) notifications = saved.map(String).slice(0, 12);
    } catch {
      /* corrupt storage — start fresh */
    }
    // First-run tour: show the 4-step overlay to signed-out visitors who have
    // never dismissed it. A live session skips it entirely, and so does a
    // visitor who has not answered the start question yet — one first-run
    // experience at a time. Answering it (chooseStart) then opens the tour over
    // the dashboard they just asked to see.
    startPending = isStartPending();
    saved = readSavedSearches();
    // A pin/unpin in the ⌘K modal updates the strip without a reload.
    const onSavedChanged = () => {
      saved = readSavedSearches();
    };
    window.addEventListener('openstrata:saved-searches-changed', onSavedChanged);
    try {
      showTour =
        !startPending &&
        localStorage.getItem('openstrata-tour-seen') !== '1' &&
        get(auth).status !== 'signed-in';
    } catch {
      /* storage unavailable — no tour */
    }
    // Watch the auth session: when a live session lands, pull the trust-fund
    // balances + series from the backend and close the sign-in modal. Every
    // fetch is best-effort — a failure just leaves the demo fallbacks. A
    // short safety timer guarantees the skeleton never hangs forever when the
    // host is unreachable.
    let generation = 0;
    let loadingTimer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = auth.subscribe((session) => {
      const current = ++generation;
      clearTimeout(loadingTimer);
      crfBalance = null;
      operatingBalance = null;
      reserveSpark = demoSpark;
      incomeSpark = [12, 14, 13, 15, 16, 15];
      reserveSeriesReady = false;
      incomeSeriesReady = false;
      balancesLoading = session.status === 'signed-in';
      if (session.status === 'signed-in') {
        const crf = fetchLedgerBalance('crf').then((b) => {
          if (current === generation) crfBalance = b.balanceBasis;
        });
        const operating = fetchLedgerBalance('operating').then((b) => {
          if (current === generation) operatingBalance = b.balanceBasis;
        });
        fetchLedgerSeries('crf', 6)
          .then((points) => {
            if (current === generation && points.length >= 2) { reserveSpark = points.map((p) => p.netBasis / 100); reserveSeriesReady = true; }
          })
          .catch(() => {});
        fetchLedgerSeries('operating', 6)
          .then((points) => {
            if (current === generation && points.length >= 2) { incomeSpark = points.map((p) => p.incomeBasis / 100); incomeSeriesReady = true; }
          })
          .catch(() => {});
        loadingTimer = setTimeout(() => {
          if (current === generation) balancesLoading = false;
        }, 2500);
        Promise.allSettled([crf, operating]).then(() => {
          if (current === generation) {
            clearTimeout(loadingTimer);
            balancesLoading = false;
          }
        });
      }
    });
    return () => {
      generation++;
      mobileMedia.removeEventListener('change', updateMobile);
      window.removeEventListener('keydown', closeOnEscape);
      clearTimeout(loadingTimer);
      unsubscribe();
      window.removeEventListener('openstrata:saved-searches-changed', onSavedChanged);
    };
  });

  function rememberNotification(message: string) {
    notifications = [message, ...notifications.filter((n) => n !== message)].slice(0, 12);
    try {
      localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(notifications));
    } catch {
      /* storage full or unavailable */
    }
  }

  // Dynamic dashboard header: time-of-day greeting + real date + signed-in name.
  const greetingKey = $derived.by((): 'goodMorning' | 'goodAfternoon' | 'goodEvening' => {
    const hour = new Date().getHours();
    if (hour < 12) return 'goodMorning';
    if (hour < 18) return 'goodAfternoon';
    return 'goodEvening';
  });
  const greeting = $derived(
    $auth.user ? `${$copy[greetingKey]}, ${$auth.user.displayName.split(/\s+/)[0]}` : $copy[greetingKey]
  );

  const liveMode = $derived($auth.status === 'signed-in');
  const workspaceName = $derived(liveMode && $auth.council ? $auth.council.name : 'Evergreen House');
  const profileInitials = $derived(
    $auth.user
      ? $auth.user.displayName.split(/\s+/).map((part) => part[0] ?? '').join('').slice(0, 2).toUpperCase()
      : 'OS'
  );

  function openAction(message: string) {
    toast = message;
    toastType = 'ok';
    rememberNotification(message);
    setTimeout(() => (toast = ''), 2600);
  }

  function openError(message: string) {
    toast = message;
    toastType = 'error';
    setTimeout(() => (toast = ''), 3600);
  }

  function submitNewStrata() {
    const name = newStrataName.trim();
    if (!name) {
      newStrataError = $copy.nameRequired;
      openError($copy.nameRequired);
      return;
    }
    newStrataError = '';
    showNewStrata = false;
    newStrataName = '';
    openAction($copy.formationCreatedToast);
  }

  function requestSignOut() {
    showAuthMenu = false;
    showSignOutConfirm = true;
  }
</script>

<svelte:head>
  <title>OpenStrata v{appVersion} · {$copy.homePageTitle}</title>
  <meta name="description" content={$copy.homeMetaDescription} />
</svelte:head>

<div class="app-shell">
  <a class="skip-link" href="#content">{$copy.skipToContent}</a>
  <aside class:mobile-open={showMobileMenu} class="sidebar" aria-label={$copy.primaryNavigation} inert={mobileViewport && !showMobileMenu}>
    <div class="brand-lockup">
      <BrandMark size={30} />
      <div>
        <div class="brand-name">open<span>strata</span></div>
        <div class="brand-subtitle">community operations</div>
      </div>
      <button class="icon-button sidebar-close" aria-label={$copy.closeNavigation} onclick={() => closeMobileMenu()}>×</button>
    </div>

    <div class="workspace-switcher">
      <div class="workspace-avatar">OS</div>
      <div class="workspace-copy"><span class="eyebrow">{$copy.workspace}</span><strong>{workspaceName} {$copy.workspace}</strong></div>
      <Icon name="chevron-down" class="h-3 w-3" />
    </div>

    <nav class="nav-groups">
      {#each navGroups as group}
        <div class="nav-group">
          <div class="nav-label">{group.label === 'Workspace' ? $copy.workspace : $copy.runBuilding}</div>
          {#each group.items as item}
            <a href={navTargets[item[0]]} class:active={isActive(navTargets[item[0]])} aria-current={isActive(navTargets[item[0]]) ? 'page' : undefined} class="nav-item no-underline">
              <Icon name={item[2]} class="h-[19px] w-[19px] nav-icon" /><span>{$copy[item[0]]}</span>
              {#if item[0] === 'legal'}<span class="nav-count">12</span>{/if}
            </a>
          {/each}
        </div>
      {/each}
    </nav>

    <div class="nav-group">
      <div class="nav-label">Evergreen House</div>
      <a href="/pay" class="nav-item no-underline"><Icon name="lightning" class="h-[19px] w-[19px] nav-icon" /><span>{$copy.payFees}</span></a>
      <a href="/tax" class="nav-item no-underline"><Icon name="file" class="h-[19px] w-[19px] nav-icon" /><span>{$copy.navTaxCra}</span></a>
      <a href="/meetings" class="nav-item no-underline"><Icon name="calendar" class="h-[19px] w-[19px] nav-icon" /><span>{$copy.navMeetings}</span></a>
    </div>

    <div class="sidebar-spacer"></div>
    <a href="/docs/manual/getting-started" class="sidebar-help no-underline">
      <div class="help-orbit"><Icon name="help" class="h-3.5 w-3.5" /></div>
      <div><strong>{$copy.needAHand}</strong><span>{$copy.helpStartHere}</span></div>
      <Icon name="arrow-up-right" class="h-3.5 w-3.5 arrow" />
    </a>
    <div class="sidebar-footer"><span class="status-dot"></span><span>{$copy.allSystemsOperational}</span><button class="mini-settings" aria-label={$copy.openSettings}><Icon name="settings" class="h-3.5 w-3.5" /></button></div>
  </aside>

  {#if showMobileMenu}<button class="scrim" aria-label={$copy.closeNavigation} onclick={() => closeMobileMenu()}></button>{/if}

  <div class="main-column">
    <div class="host-connect-row"><HostConnect /></div>
    <header class="topbar">
      <div class="mobile-brand"><button class="icon-button menu-button" aria-label={$copy.openNavigation} aria-expanded={showMobileMenu} onclick={openMobileMenu}><Icon name="menu" class="h-4 w-4" /></button><BrandMark size={22} /><strong>open<span>strata</span></strong></div>
      <div class="breadcrumbs"><span>Give A Bit {$copy.workspace}</span><b>/</b><strong>{$copy.overview}</strong></div>
      <div class="topbar-actions">
        <button class="search-box" onclick={openSearch} title={$copy.search}><Icon name="search" class="h-4 w-4" /><span class="search-placeholder">{$copy.search}</span><kbd>⌘ K</kbd></button>
        <button class="icon-button mobile-search" aria-label={$copy.search} onclick={openSearch}><Icon name="search" class="h-4 w-4" /></button>
        <button class="icon-button" onclick={toggleTheme} aria-label={$copy.toggleTheme} title={$copy.toggleTheme}>{#if $theme === 'dark'}<Icon name="sun" class="h-4 w-4" />{:else}<Icon name="moon" class="h-4 w-4" />{/if}</button>
        <button class="icon-button accent-toggle" onclick={cycleAccent} aria-label={$copy.themeBrokerage} title="{$copy.themeBrand}: {$accent === 'orange' ? 'orange' : 'green'}">{#if $accent === 'orange'}<span class="h-3.5 w-3.5 rounded-full border border-border" style="background:#f97348"></span>{:else}<span class="h-3.5 w-3.5 rounded-full border border-border" style="background:#2d6a4f"></span>{/if}</button>
        <LanguageSwitcher />
        <button class="icon-button notification-button" aria-expanded={showNotifications} aria-label={$copy.notifications} onclick={() => (showNotifications = !showNotifications)}><Icon name="bell" class="h-4 w-4" /><i></i></button>
        {#if showNotifications}
          <div class="notifications-panel" role="menu" aria-label={$copy.notifications}>
            <NotificationsFeed />
          </div>
        {/if}
        {#if liveMode && $auth.user}
          <div class="auth-wrap">
            <button class="profile-button" aria-expanded={showAuthMenu} aria-label={$copy.openProfileMenu} onclick={() => (showAuthMenu = !showAuthMenu)}><span class="profile-avatar">{profileInitials}</span><span class="profile-name">{$auth.council?.name ?? $auth.user.displayName}</span><Icon name="chevron-down" class="h-3 w-3" /></button>
            {#if showAuthMenu}
              <div class="auth-menu" role="menu" aria-label={$copy.profile}>
                <div class="auth-menu-user"><strong>{$auth.user.displayName}</strong><span>{$auth.user.email}</span>{#if $auth.council}<em>{$auth.council.name} · {$auth.user.role}</em>{/if}</div>
                <button role="menuitem" onclick={requestSignOut}><span>{$copy.signOut}</span><Icon name="arrow-up-right" class="h-3 w-3" /></button>
              </div>
            {/if}
          </div>
        {:else}
          <button class="signin-button" onclick={() => (showAuth = true)}>{$copy.signIn}</button>
        {/if}
      </div>
    </header>

    <main id="content" class="content">
      <!-- First-visit question. Hidden unless `<html>` carries `start-pending`,
           which the inline script in app.html sets before the first paint. -->
      <StartChoice onChoose={chooseStart} onSignIn={() => (showAuth = true)} />

      <div class="dashboard-body">
      <!-- The dashboard stays on screen. The annual page at the foot of it is the
           one printed artifact, so everything above it carries `no-print`. -->
      <div class="no-print">
      <DemoBanner />
      <div class="sticky top-[72px] z-30 mb-4 min-w-0 max-sm:top-16"><PayRail /></div>
      <ResumeChip />
      <section class="welcome-row">
        <div><div class="date-kicker">{formatDate(new Date(), $locale, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} <span class:demo={!liveMode} class="live-pill"><span class="status-dot"></span> {liveMode ? $copy.live : $copy.demo}</span></div><h1>{greeting}</h1><p>{$copy.subtitle}</p><button class="tour-replay" type="button" onclick={() => (showTour = true)}><Icon name="spark" class="h-3 w-3" />{$copy.tourReplay}</button></div>
        <button class="primary-button" onclick={() => (showNewStrata = true)}><span class="plus">+</span>{$copy.newStrata}<span class="button-arrow">↗</span></button>
      </section>

      <TaskList />

      {#if saved.length > 0}
        <div class="saved-strip">
          <Icon name="search" class="h-3.5 w-3.5 saved-strip-icon" />
          {#each saved as pin (pin)}
            <span class="saved-pin">
              <a href={`/search?q=${encodeURIComponent(pin)}`}>{pin}</a>
              <button
                type="button"
                class="saved-drop"
                aria-label="{$copy.closeDialog}: {pin}"
                onclick={() => {
                  saved = unsaveSearch(saved, pin);
                  writeSavedSearches(saved);
                }}
              >×</button>
            </span>
          {/each}
        </div>
      {/if}

      <section class="metric-grid" aria-label={$copy.communityOverview}>
        <article class="metric-card metric-primary"><div class="metric-top"><span class="metric-label">{$copy.communities}</span><span class="metric-icon"><Icon name="home" class="h-4 w-4" /></span></div><strong>{formatNumber(1, $locale, { minimumIntegerDigits: 2 })}</strong>{#if !liveMode || incomeSeriesReady}<Sparkline values={incomeSpark} tone="orange" />{/if}<div class="metric-foot">		<span class="trend up">↗ 1 {$copy.thisMonth}</span><span>{$copy.activeWorkspaces}</span></div></article>
        <article class="metric-card"><div class="metric-top"><span class="metric-label">{$copy.openActions}</span><span class="metric-icon amber-icon"><Icon name="alert" class="h-4 w-4" /></span></div><strong>{formatNumber(7, $locale, { minimumIntegerDigits: 2 })}</strong><div class="metric-foot">		<span class="trend warning">2 {$copy.urgent}</span><span>{$copy.acrossBuildings}</span></div></article>
        <article class="metric-card"><div class="metric-top"><span class="metric-label">{$copy.reserveFunds}</span><span class="metric-icon blue-icon"><Icon name="dollar" class="h-4 w-4" /></span></div>{#if liveMode && crfBalance === null}<strong class="balance-status" role="status">{balancesLoading ? $copy.balanceLoading : $copy.balanceUnavailable}</strong>{:else}<strong>{formatCurrency(crfBalance ?? books.crf.equity / 100, $locale, { maximumFractionDigits: 0 })}</strong>{/if}{#if !liveMode || reserveSeriesReady}<Sparkline values={reserveSpark} tone="blue" />{/if}<div class="metric-foot"><span>{#if liveMode && operatingBalance === null}{balancesLoading ? $copy.balanceLoading : $copy.balanceUnavailable}{:else}{formatCurrency(operatingBalance ?? books.operating.cash / 100, $locale, { maximumFractionDigits: 0 })} {$copy.operatingFund}{/if}</span><span>{$copy.yearToDate}</span></div></article>
        <article class="metric-card"><div class="metric-top"><span class="metric-label">{$copy.complianceHealth}</span><span class="metric-icon purple-icon"><Icon name="shield" class="h-4 w-4" /></span></div><strong>{health.score}<span class="metric-unit">/100</span></strong><div class="health-bar"><span style={`width: ${health.score}%`}></span></div><div class="metric-foot"><span class:down={healthDelta < 0} class="trend">{healthDelta < 0 ? '↘' : healthDelta > 0 ? '↗' : '→'} {Math.abs(healthDelta)} {$copy.healthTrendOverSix}</span><span>{$copy.acrossBuildings}</span></div></article>
      </section>

      <HealthTrend rows={healthMonths} filed={filedForms} />

      <section class="main-grid">
        <div class="left-stack">
          <div class="section-heading"><div><h2>{$copy.yourBuildings}</h2><p>{$copy.buildingsSubtitle}</p></div><button class="text-button" onclick={() => goto('/units')}>{$copy.viewAll}<span>→</span></button></div>
          <div class="building-grid">
            {#each buildings as building}
              <!-- One real button per card (the name) is stretched over the
                   whole card by `.building-open::after`, so the keyboard and
                   the pointer reach the same target without a clickable div. -->
              <div class="building-card">
                <button class="more-button" aria-label="{$copy.moreOptionsFor} {building.name}" onclick={() => goto(building.href)}>•••</button>
                <div class="building-top"><div class={`building-avatar ${building.tone}`}>{building.glyph}</div><span class={`health-chip ${building.tone}`}><i></i>{building.health}% {$copy.health}</span></div>
                <div class="building-info"><h3><button type="button" class="building-open" onclick={() => (selectedBuilding = building)}>{building.name}</button></h3><p>{building.location} <span>·</span> {building.units}</p></div>
                <div class="building-progress"><div class="progress-label"><span>{$copy.communityHealth}</span><strong>{building.health}%</strong></div><div class="progress-track"><span class={building.tone} style={`width: ${building.health}%`}></span></div></div>
                <div class={`building-status ${building.tone}`}><span class="status-symbol"><Icon name={building.tone === 'green' ? 'check' : building.tone === 'amber' ? 'alert' : 'arrow-up-right'} class="h-3 w-3" /></span>{building.issue}<span class="status-arrow">→</span></div>
              </div>
            {/each}
          </div>

          <div class="section-heading action-heading"><div><h2>{$copy.quickActions}</h2><p>{$copy.commonWork}</p></div></div>
          <div class="action-grid">
            <button class="action-card orange" onclick={() => (showNewStrata = true)}><span class="action-glyph"><Icon name="plus" class="h-4 w-4" /></span><span><strong>{$copy.createStrata}</strong><small>{$copy.createStrataHint}</small></span><b>→</b></button>
            <button class="action-card purple" onclick={() => goto('/meetings')}><span class="action-glyph"><Icon name="calendar" class="h-4 w-4" /></span><span><strong>{$copy.planMeeting}</strong><small>{$copy.planMeetingHint}</small></span><b>→</b></button>
            <button class="action-card blue" onclick={() => goto('/legal')}><span class="action-glyph"><Icon name="scale" class="h-4 w-4" /></span><span><strong>{$copy.findLegalSource}</strong><small>{$copy.findLegalSourceHint}</small></span><b>→</b></button>
            <button class="action-card green" onclick={() => goto('/calendar')}><span class="action-glyph"><Icon name="wrench" class="h-4 w-4" /></span><span><strong>{$copy.logRequest}</strong><small>{$copy.dashboardDates}</small></span><b>→</b></button>
          </div>
        </div>

        <aside class="right-stack">
          <section class="panel"><div class="panel-heading"><div><h2>{$copy.activity}</h2><p>{$copy.acrossWorkspace}</p></div><button class="icon-button" aria-label={$copy.activityFilters} onclick={() => goto('/tools#live-demos')}>•••</button></div><div class="activity-list">{#each activities as activity}<button class="activity-item" onclick={() => goto(activity.href)}><span class={`activity-icon ${activity.tone}`}><Icon name={activity.icon} class="h-3.5 w-3.5" /></span><span class="activity-copy"><strong>{activity.title}</strong><small>{activity.meta}</small></span><Icon name="chevron-right" class="h-3.5 w-3.5 activity-chevron" /></button>{/each}</div><button class="panel-link" onclick={() => goto('/calendar')}>{$copy.activityHistory} <span>→</span></button></section>
          <RailsStatus />
          <HealthScore />
          <RateSparkline />
          <ChainViz />
          <DeadlineCalendar />
          <SatohashStatus />
        </aside>
      </section>

      <!-- Proof band: one honest row that closes the page with purpose. -->
      <div class="proof-band">
        <div class="proof-card">
          <div class="proof-mark orange"><Icon name="shield" class="h-5 w-5" /></div>
          <div class="proof-body"><strong>{$copy.dashboardHealthTitle}</strong><span>{$copy.dashboardHealthDetail}</span></div>
          <a href="/compliance" class="proof-cta">{$copy.governance} <span>→</span></a>
        </div>
        <div class="proof-card">
          <div class="proof-mark green"><Icon name="bitcoin" class="h-5 w-5" /></div>
          <div class="proof-body"><strong>{$copy.proofCustodyTitle}</strong><span>{$copy.proofCustodyBody}</span></div>
          <a href="/custody" class="proof-cta">{$copy.custodyLink} <span>→</span></a>
        </div>
        <div class="proof-card">
          <div class="proof-mark blue"><Icon name="clock" class="h-5 w-5" /></div>
          <div class="proof-body"><strong>{$copy.proofClocksTitle}</strong><span>{$copy.proofClocksBody}</span></div>
          <a href="/docs" class="proof-cta">{$copy.status} <span>→</span></a>
        </div>
      </div>
      </div>

      <section class="mt-10 print:mt-0" aria-labelledby="year-sheet-heading">
        <div class="mb-4 flex flex-wrap items-end justify-between gap-3 no-print">
          <div>
            <p class="text-xs font-bold uppercase tracking-wide text-brand-700">{$copy.yearSheetKicker}</p>
            <h2 id="year-sheet-heading" class="text-xl font-bold text-slate-900">{$copy.yearSheetTitle}</h2>
            <p class="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600">{$copy.yearSheetLede}</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button
              class="rounded-xl bg-slab px-4 py-2 text-sm font-bold text-slab-ink transition-colors hover:bg-slab-raised"
              onclick={() => window.print()}>{$copy.yearSheetPrint}</button
            >
            <span class="text-xs text-slate-500">{$copy.yearSheetPrintNote}</span>
          </div>
        </div>
        <YearSheet sheet={yearSheet} />
      </section>
      </div>
    </main>

    <footer class="site-footer">
      <div class="footer-top">
        <div class="footer-brand">
          <div class="brand-lockup footer-lockup">
            <BrandMark size={26} />
            <div>
              <div class="brand-name">open<span>strata</span></div>
              <div class="brand-subtitle">community operations</div>
            </div>
          </div>
          <p>{$copy.footerTag}</p>
          <span class="footer-note">{$copy.builtEverywhere}</span>
        </div>
        <div class="footer-links">
          <div>
            <h3>{$copy.product}</h3>
            <a href="/">{$copy.overview}</a>
            <a href="/units">{$copy.navUnits}</a>
            <a href="/accounting">{$copy.navAccounting}</a>
            <a href="/pay">{$copy.navPay}</a>
            <a href="/tax">{$copy.navTaxCra}</a>
            <a href="/calendar">{$copy.navCalendar}</a>
            <a href="/meetings">{$copy.navMeetings}</a>
          </div>
          <div>
            <h3>{$copy.trustLegal}</h3>
            <a href="/custody">{$copy.custodyLink}</a>
            <a href="/legal">{$copy.legal}</a>
            <a href="/compliance">{$copy.complianceKb}</a>
            <a href="/templates">{$copy.templates}</a>
            <a href="/faq">{$copy.faqTitle}</a>
            <a href="/privacy">{$copy.privacy}</a>
            <a href="/terms">{$copy.terms}</a>
          </div>
          <div>
            <h3>{$copy.resources}</h3>
            <a href="/blog">{$copy.blogTitle}</a>
            <a href="/changelog">{$copy.changelogLink}</a>
            <a href="/rss">{$copy.rssTitle}</a>
            <a href="/rss.xml" class="rss-chip" title={$copy.subscribeViaRss} aria-label={$copy.subscribeViaRss}><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.18 17.82a2.18 2.18 0 1 0 0 4.36 2.18 2.18 0 0 0 0-4.36zM4 4.44v3.6C12.9 8.04 20 15.1 20 24h3.6C23.6 14.6 13.4 4.44 4 4.44zM4 10.1v3.6c5.7 0 10.3 4.6 10.3 10.3h3.6C17.9 14.9 9.1 10.1 4 10.1z"/></svg> RSS</a>
            <a href="/spec">{$copy.specTitle}</a>
            <a href="mailto:hello@giveabit.io">{$copy.contact}</a>
          </div>
        </div>
      </div>
      <div class="footer-bottom">
        <div class="footer-bottom-row">
          <span>© {footerYear} OpenStrata · A Give A Bit project</span>
          <span class="footer-meta">
            <span>v{appVersion}</span>
            <a href="/docs">{$copy.status}</a>
            <a href="https://github.com/kitsboy/openstrata" target="_blank" rel="noopener noreferrer">{$copy.githubLabel} ↗</a>
          </span>
        </div>
        <p class="footer-legal">{$copy.legalDisclaimer}</p>
        <p class="footer-cookie-notice">{$copy.footerCookieNotice}</p>
      </div>
    </footer>
  </div>        <nav class="mobile-nav" aria-label={$copy.mobileNavigation}><a href="/" class:active={isActive('/')}><Icon name="home" class="h-4 w-4" />{$copy.overview}</a><a href="/units" class:active={isActive('/units')}><Icon name="building" class="h-4 w-4" />{$copy.buildings}</a><a href="/pay" class:active={isActive('/pay')}><Icon name="lightning" class="h-4 w-4" />{$copy.navPay}</a><a href="/accounting" class:active={isActive('/accounting')}><Icon name="coins" class="h-4 w-4" />{$copy.finances}</a><button aria-expanded={showMobileMenu} onclick={openMobileMenu}><Icon name="menu" class="h-4 w-4" />{$copy.menu}</button></nav>
</div>

{#if selectedBuilding}
  <div class="modal-backdrop" role="presentation" onclick={(event) => event.target === event.currentTarget && (selectedBuilding = null)}>
    <dialog open class="modal" aria-labelledby="building-detail-title" aria-modal="true" tabindex="-1" use:focusModal={() => (selectedBuilding = null)}>
      <button class="modal-close" aria-label={$copy.closeDialog} onclick={() => (selectedBuilding = null)}><Icon name="close" class="h-3.5 w-3.5" /></button>
      <div class="modal-icon"><Icon name="building" class="h-5 w-5" /></div>
      <div class="eyebrow">{$copy.yourBuildings}</div>
      <h2 id="building-detail-title">{selectedBuilding.name}</h2>
      <p>{selectedBuilding.location} <span>·</span> {selectedBuilding.units}</p>
      <div class="building-detail-row">
        <div><span class="metric-label">{$copy.communityHealth}</span><strong>{selectedBuilding.health}%</strong><div class="health-bar"><span style="width: {selectedBuilding.health}%"></span></div></div>
        <div><span class="metric-label">{$copy.openActions}</span><strong>{formatNumber(selectedBuilding.tone === 'green' ? 0 : selectedBuilding.tone === 'amber' ? 2 : 4, $locale)}</strong></div>
        <div><span class="metric-label">{$copy.health}</span><strong class={`health-chip ${selectedBuilding.tone}`}>{selectedBuilding.issue}</strong></div>
      </div>
      <p class="text-xs text-slate-400 mt-3">{$copy.drillDownNote}</p>
      <div class="modal-actions">
        <button class="secondary-button" onclick={() => (selectedBuilding = null)}>{$copy.close}</button>
        <a class="primary-button no-underline" href={selectedBuilding.href}>{$copy.openLotList} <span>→</span></a>
      </div>
    </dialog>
  </div>
{/if}

{#if showAuth}
  <AuthModal close={() => (showAuth = false)} />
{/if}

{#if showNewStrata}
  <div class="modal-backdrop" role="presentation" onclick={(event) => event.target === event.currentTarget && (showNewStrata = false)}>
    <dialog open class="modal" aria-labelledby="new-strata-title" aria-modal="true" tabindex="-1" use:focusModal={() => { showNewStrata = false; newStrataError = ''; }}><button class="modal-close" aria-label={$copy.closeDialog} onclick={() => (showNewStrata = false)}><Icon name="close" class="h-3.5 w-3.5" /></button><div class="modal-icon"><Icon name="plus" class="h-5 w-5" /></div><div class="eyebrow">{$copy.formationWorkspace}</div><h2 id="new-strata-title">{$copy.startNewStrata}</h2><p>{$copy.formationDescription}</p>		<label for="new-strata-name">{$copy.communityName}<input id="new-strata-name" bind:value={newStrataName} class:input-invalid={!!newStrataError} aria-invalid={!!newStrataError} placeholder={$copy.communityNamePlaceholder} /></label>{#if newStrataError}<p class="inline-error" role="alert"><Icon name="alert" class="h-3 w-3" /> {newStrataError}</p>{/if}<label>{$copy.jurisdiction}<select><option>British Columbia, Canada</option><option>Alberta, Canada</option><option>Ontario, Canada</option></select></label><div class="modal-actions"><button class="secondary-button" onclick={() => { showNewStrata = false; newStrataError = ''; }}>{$copy.cancel}</button>	<button class="primary-button" onclick={submitNewStrata}>{$copy.createWorkspace} <span>→</span></button></div><small>{$copy.legalReview}</small></dialog>
  </div>
{/if}

{#if toast}<div class="toast {toastType === 'error' ? 'toast-error' : ''}" role="status" aria-live="polite"><span><Icon name={toastType === 'error' ? 'alert' : 'check'} class="h-2.5 w-2.5" /></span>{toast}</div>{/if}

{#if showTour}<Tour onFinish={() => (showTour = false)} />{/if}

{#if showSignOutConfirm}
  <ConfirmDialog
    title={$copy.confirmSignOut}
    message={$copy.confirmSignOutMessage}
    confirmLabel={$copy.signOut}
    bind:open={showSignOutConfirm}
    onConfirm={() => signOut()}
  />
{/if}

<style>
  /* The card title is a real button for keyboard users; it must still read as
     the card's heading, not as a button. */
  .building-card {
    position: relative;
  }
  /* The name button's stretched hit area: the card stays a plain div, but every
     click that is not on the ••• button lands on the button itself. */
  .building-open::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }
  .more-button {
    position: absolute;
    top: 10px;
    right: 12px;
    z-index: 1;
  }
  .building-open {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-align: left;
    cursor: pointer;
  }
  .building-open:hover,
  .building-open:focus-visible {
    text-decoration: underline;
  }
  .building-open:focus-visible {
    outline: 2px solid var(--brand-text);
    outline-offset: 2px;
  }
</style>
