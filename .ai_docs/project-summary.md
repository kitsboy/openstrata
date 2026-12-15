# Project Summary — OpenStrata (Hermes Strata)

**What:** A SvelteKit-based strata property management and compliance platform.
**Domain:** openstrata.giveabit.io
**Version:** v0.3.72 site / v0.3.28 backend API (SvelteKit 2 + Svelte 5, backend in `backend/`)
**Last Updated:** 2026-12-14

## One-Liner
OpenStrata brings Bitcoin sovereignty to strata property management — with BCFSA compliance tools, interactive wizards, pitch decks, and a complete documentation suite for strata councils.

## Core Features
- Evergreen House demo: 40 lots, 4 floors, three separate funds, and a CRA desk (sample data, not a filing)
- Pay page where e-transfer, Bitcoin, and Lightning are always offered. Destinations are demo-only
- UI refinement is standing work. The floor plan, one-lot pay sheet, September close, and the 30-day strip have shipped. `/roadmap` still offers four unpicked sheets from 2026-10-30. Three polish offers from 2026-12-14 are in `docs/KIMI-HANDOFF.md`. Wait for a pick. See `docs/ROADMAP.md`
- Compliance tools (BCFSA — BC Financial Services Authority)
- Strata wizard for property setup and management
- Bar/Line chart visualizations for financial data
- Pitch deck for investor/stakeholder presentations
- Blog, roadmap, and documentation portal
- RSS feed for updates
- Donation modal for community funding
- Tools for strata fee calculations and projections

## Tech Stack
SvelteKit 2 + Svelte 5 + TypeScript + Vite 6 + Tailwind CSS v4
Static SPA deployed to Cloudflare Pages

## Integrations
- Satohash API client present in `src/lib/satohash.ts` (thin HTTP client, graceful offline) — UI wiring deferred until Satohash API is confirmed ready
- Phase 3 backend (`backend/`): immutable trust ledger, Rosa compliance RAG, Ziggy treasury, fee billing + late notices, bylaw enforcement, Form B/F, meetings, and sovereign payment rails (Bitcoin on-chain, Lightning/LNURL, Liquid, PayNym BIP-47, Nostr) with BIP-173 checksum validation, wired as `/api/v1/*` behind Fastify. Rails are prepared-but-not-connected (daemons provisioned later)
- Revocable sessions (migration `0009`): tokens name a server-side session, so logout, a role change, or a reused refresh token ends a credential inside its lifetime
- Append-only audit log (migration `0009`): every state-changing route records actor, action, outcome and target — including refusals — readable by a council admin at `GET /api/v1/audit/events`
- Signed-out CAD spot (`src/lib/api/cad-rate.ts`): mempool.space public prices, labelled Market. The sample 96,500 is the fallback and is not badged live
- Migration `0010_payment_quote_rate.sql` stores the CAD-per-BTC integer a quote used. It has passed the local database gate. It is not applied on a public host

## Quality gates

Counts below the first bullet are the 2026-10-27 record. Later runs are in `current-status.md`. The last full frontend run noted in the 2026-12-14 chat was 897 tests at v0.3.70. v0.3.71 and v0.3.72 ran focused suites (13, then 22) plus Svelte check 0/0. Re-run before treating any count as current.

- `npm run check` passes (0 errors, 0 warnings) as of v0.3.72
- `npm test` at the repo root: **312** frontend tests as of 2026-10-27. Counts move; run `npm run audit:i18n` rather than trusting an old key number
- `npm run audit:i18n` and `npm run audit:contrast` are live gates in CI; the hard-coded copy list inside `audit:i18n` is warning-level and currently long (six routes have no i18n import at all — see `current-status.md`)
- `npm run build` passes via Cloudflare Pages auto-deploy from main
- `backend/` — `npm test` inside `backend/`: **360 passed / 8 skipped** as of 2026-10-27 (the eight are the Postgres E2E file, skipped while `DATABASE_URL` is unset), and **368/368** once a Postgres is up. Migrations are DDL: they are only verified by being executed. `0009` has been executed against PostgreSQL 17.11 + pgvector 0.8.7 (`d220d6f`) and the exact commands are in `sop-workflow.md`, since there is no committed local-Postgres harness yet

