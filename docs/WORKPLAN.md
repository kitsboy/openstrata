# Hermes Strata — Workplan

**Last updated:** 2026-12-14
**Status:** Phase 1 complete. Phase 2 complete. Phase 3 code is in tree. The public site is v0.3.72. The API package is v0.3.28 and is not on a public host. Evergreen House workspace shipped 2026-09-30.

---

## Now — 2026-12-14

Site v0.3.72 is on https://openstrata.giveabit.io. Read `docs/KIMI-HANDOFF.md` from the top and `SESSION-SUMMARY-2026-12-14.md`.

v0.3.69 through v0.3.72 shipped outside the sheet queue (one labelled rate, a Market spot, a still pitch walk, a scrolling pay dock, catalogued dock and rails, tighter footers, the warning under the dock). Three polish offers from that chat are unstarted and are listed in the handoff.

The four sheets below are still the unpicked product queue. The public `/roadmap` page still shows them. Do not start them until Cam picks one or two.

## Sheet queue — still unpicked since 2026-10-30

Evergreen House is on `main` (LMS 2847, 40 lots, pages `/units`, `/accounting`, `/pay`, `/tax`, `/calendar`, `/meetings`). Sample data. Payment destinations are not payable. Tax copy is not a filing.

Next product work is the UI refinement queue in [ROADMAP.md](ROADMAP.md). Four items are offered and not chosen:

1. A bank deposit reconciliation with its timing differences (`/accounting`)
2. A reconciliation of the month's levy collections to the trust (`/accounting`)
3. A turnover sheet for a sale closing (`/units/[lot]`)
4. A reserve-fund study comparison (`/accounting`)

Shipped: the renewals calendar, the lien status file and the Form K reminder letters (v0.3.63), the special-levy letter, the bylaw hearing minute extract and the owner's insurance notice (v0.3.62), the bylaw hearing notice, the payroll remittance worksheet and the insurance summary (v0.3.61, the three offered items whose slots three of the four above now take), the vendor spend summary, the arrears ladder as a letter to one owner and the reserve contribution statement (v0.3.60, the three offered items whose slots three of the four above now take), the Form F certificate, the AGM notice to owners and the bylaw fine register (v0.3.59), the payables at the close, the September trial balance, the AGM proxy card and the fee schedule by lot (v0.3.58), the levy statement, the budget in the reader's language and the Form K register in the package (v0.3.57), the close reconciliation (v0.3.56), the cash statement with its chain (v0.3.55), the arrears ladder on paper (v0.3.54), the AGM package in one print, filters that stay put, and the budget's reasons beside the variance (v0.3.53), the budget that prints with the year's deadlines on one page (v0.3.52), the receipt on `/pay` and a search that reaches lots, journal entries and tax sections (v0.3.51), the year on one page at `/` and the AGM packet on `/meetings` (v0.3.50), the reserve fund's five-year picture on `/accounting` (v0.3.49, offered), the Form K register at `/units/register` (v0.3.48, offered), the funds following the month with a Form K recorded from the lot's sheet (v0.3.47, requested outside the queue), health over time on `/` (v0.3.46, offered), and aged arrears on `/accounting` with a lot's own sheet at `/units/207` (v0.3.45, picked from the 2026-10-28 offer). Before that, the floor plan on `/units` and the statement on `/accounting` (v0.3.44), and from the 2026-10-16 offer: September close (`/accounting`, v0.3.40), the next 30 days once (`/tax` and `/calendar`, v0.3.41) and You are here (`/changelog`, v0.3.43). Wherever the queue is copied (here, `static/llms.txt`, the `/roadmap` page), keep it the same four.

The interface keeps being refined as the product grows. After every push that changes what a person sees, offer exactly four upgrades and wait. Cam picks one or two. Only those are polished. When a pick ships, replace it so four remain. Do not start this queue before a pick.

The phase checklists below are the historical tracker. Do not reopen a checked item because this note is newer.

---

## Phase 1 — Foundation ✅ COMPLETE

- [x] Light-themed Hermes Strata marketing site (SvelteKit + Tailwind)
- [x] Live dashboard with treasury, occupancy, EPR, unit matrix, charts
- [x] BC Compliance knowledge base (`/compliance`, `compliance.ts`, `BC-STRATA-COMPLIANCE.md`)
- [x] RSS & API hub (`/rss`)
- [x] Strata Tools interactive modules (`/tools`)
- [x] Docs, Spec, Blog pages
- [x] Footer: careers dropdown, BTC/LN donate modal, social icons
- [x] Brand logo, jurisdiction selector
- [x] Triple knowledge retention (UI + code + markdown)

## Phase 2 — Supercharge & Document (CURRENT)

- [x] Executive summary, workplan, BCFSA strategy docs
- [x] Kimi handoff prompt (SOURCE-OF-TRUTH + KIMI-HANDOFF)
- [x] Full Strata Tool module map (30+ modules)
- [x] About page with cost savings, product stack, BCFSA paths
- [x] Roadmap/paths page
- [x] Supercharged homepage with graphs and competitive facts
- [x] Building Template Wizard (onboarding flow) — live at /tools/wizard
- [x] Full interface localization across all routes (461 catalog keys, hardened `npm run audit:i18n`)
- [x] FAQ page (/faq) and prerendered RSS feed (/rss.xml)
- [x] `npm run check` passing — 0 type errors, 0 accessibility warnings
- [x] E-transfer auto-reconciliation prototype (interactive demo on /tools) ✅ COMPLETE
- [x] WORKPLAN.md updated: Phase 2 audit complete; KIMI-HANDOFF, ROADMAP, LATEST-UPDATE, .ai_docs current-status all refreshed

## Phase 3 — Core Product (Q3 2026)

- [x] Docker stack: Rosa RAG + Ziggy treasury + API (+ Postgres/pgvector) — scaffold in `backend/`
- [x] Multi-account trust ledger (Operating, CRF, Special Levy) — append-only data model + migrations + API
- [x] Rosa RAG pgvector/Ollama adapter — `vectorRetriever` wired in `index.ts`, same `Retriever` contract + `composeAnswer` strictness, keyword fallback when pgvector/Ollama unavailable (this run)
- [x] Rosa corpus → pgvector indexer — `backend/src/rosa/ingest-vector.ts` (embeds the BC corpus with Ollama `/api/embeddings`, upserts into `corpus_chunk`, idempotent per citation); `rosa index` + `rosa reset` CLI (this run)
- [x] Ziggy PSBT/multisig broadcast + on-chain reconcile seam — `broadcastPsbt` / `postSpendToLedger` + `POST /api/v1/treasury/psbt/broadcast`; marks ready plans broadcasted, posts the debit to the trust ledger (this run)
- [x] Ziggy on-chain broadcast plug-in seam — `backend/src/ziggy/node-broadcast.ts`: both node paths live — the PSBT workflow seam (`walletprocesspsbt → finalizepsbt → sendpsbt`, BIP174; never fabricates, throws when the wallet is missing or finalize is incomplete) with the raw-tx seam (`sendrawtransaction`) as the watch-only fallback; the broadcast endpoint tries the workflow first and returns the real txid when `BITCOIN_RAIL_ENABLED=true` + `BITCOIN_NODE_URL` + rpc auth (this run)
- [x] Deployment docs rewritten for Tailscale-first, per-user-tailnet self-hosting (any operator brings their own Tailscale; API at host MagicDNS name; Postgres never public) + `docs/TAILSCALE-ONBOARDING.md` self-contained onboarding walkthrough (this run)
- [x] Automated fee billing + late notices — `backend/src/billing/` + `POST /api/v1/billing/run`
- [ ] Form B/F generator with deadline tracking
- [x] Bylaw enforcement state machine API (`BLOCK_FINE_ACTIONS`, fine caps) — `backend/src/enforcement/` + `/api/v1/bylaw/*`
- [ ] Meeting quorum calculator + voting engine
- [ ] PWA manifest + service worker

## Phase 4 — Sovereign Layer (Q4 2026)

- [ ] Satohash API integration (payment/rule stamping)
- [x] Lightning LNURL with CAD rate lock — `backend/src/rails/` + `POST /api/v1/payments/quote`
- [x] Nostr npub per unit identity + BIP-47 PayNym + Liquid recipients — validated/quoteable in `backend/src/rails/`
- [ ] External multisig watch-only (xpub import)
- [ ] CRT evidence export (PDF bundle)
- [ ] Transparent sub-accounts (Pool, Garden, War Chest)

## Phase 5 — Scale (2027+)

- [ ] Licensed brokerage multi-building dashboard
- [ ] Bank feed import (Plaid/Flinks)
- [ ] BOLT-12 recurring offers for monthly fees
- [ ] BTC war chest DCA module
- [ ] Agent payments (HERMES/Grok orchestration)
- [ ] ON/AB/US law packs via config.yaml
- [ ] OpenStrata portable export format

---

## File Map (do not break)

```
openstrata/
├── docs/
│   ├── BC-STRATA-COMPLIANCE.md    # SPA/BCFSA compliance KB
│   ├── EXECUTIVE-SUMMARY.md       # This executive doc
│   ├── WORKPLAN.md                # This workplan
│   ├── BCFSA-STRATEGY.md          # Competitive/regulatory strategy
│   ├── PRODUCT-PLAN.md            # Full product vision
│   ├── ROADMAP.md                 # Timeline and paths
│   └── KIMI-HANDOFF.md            # Handoff prompt for M4 Kimi
├── SOURCE-OF-TRUTH.md             # Project source of truth
├── hermes-strata-app-framework-v2.md
├── public/logo.png
├── src/
│   ├── lib/
│   │   ├── compliance.ts          # Structured compliance data
│   │   ├── data.ts                # Mock data, API endpoints, jobs
│   │   ├── marketing.ts           # Facts, savings, positioning
│   │   ├── strata-tool.ts         # 30+ tool modules
│   │   ├── nav.ts                 # Navigation items
│   │   └── components/            # UI components
│   └── routes/
│       ├── +page.svelte           # Dashboard (homepage)
│       ├── about/+page.svelte     # About / marketing
│       ├── compliance/+page.svelte
│       ├── roadmap/+page.svelte   # Paths and timeline
│       ├── tools/+page.svelte     # Strata Tool hub
│       ├── tools/wizard/+page.svelte # Building Template Wizard
│       ├── docs/+page.svelte
│       ├── rss/+page.svelte
│       ├── rss.xml/+server.ts  # Prerendered RSS 2.0 feed
│       ├── faq/+page.svelte
│       ├── legal/+page.svelte
│       ├── templates/+page.svelte
│       ├── pitch/+page.svelte
│       ├── spec/+page.svelte
│       └── blog/+page.svelte
```

---

## Build & Deploy

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static output to build/
```

Deployed via Cloudflare (adapter-static).