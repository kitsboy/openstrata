# SOURCE-OF-TRUTH — OpenStrata / Hermes Strata

**Generated:** July 2026 — **latest revision 2026-12-14 at site v0.3.72 (Grok, M3)**  
**Machine:** M3 codes. Kimi, Hermes, and Obsidian live on THOR. Do not edit `~/MASTER-BRAIN/` from M3.  
**GitHub:** https://github.com/kitsboy/openstrata  
**Live site:** https://openstrata.giveabit.io (Cloudflare Pages from `main`). Backend API package v0.3.28, Tailscale-only, not on a public URL.

> **Version note.** This document was assembled in July 2026 and is deliberately
> high-level; it is *not* a file-by-file index (that is `DIRECTORY-MAP.md`) and
> it is not the current status (that is `.ai_docs/current-status.md` and
> `LATEST-UPDATE.md`). Where it disagrees with those, **they win.**

---

## Project Identity

- **Name:** Hermes Strata (OpenStrata protocol)
- **One-line:** BCFSA-aware strata operations software — cheaper, faster, provable. Fiat + optional Bitcoin sovereignty.
- **Folder:** /Users/cam/projects/openstrata
- **Live:** Deployed via Cloudflare (static SvelteKit build)
- **Parent:** Give A Bit (https://giveabit.io)
- **Contact:** hello@giveabit.io

---

## Related Give A Bit Projects

| Project | Role | Status |
|---------|------|--------|
| **Satohash** (satohash.io) | Proof layer — OpenTimestamps | v4.1 in progress |
| **OpenStrata** (this repo) | Operations + protocol | Marketing site live |
| **Hermes** (THOR) | Orchestrator agent | Kimi and Obsidian on THOR |

---

## Tech Stack

- **Frontend:** SvelteKit 2 + Svelte 5 + Tailwind CSS 4
- **Frontend build:** Vite 6, adapter-static -> Cloudflare (static site; mock data in `src/lib/`)
- **Backend (Phase 3, scaffolded in `backend/`):** Node 22 + TypeScript (ESM), Fastify 5, PostgreSQL 17 + pgvector, Docker Compose
- **Backend services:** immutable append-only trust ledger, Rosa compliance RAG, Ziggy treasury state machine

```bash
npm install && npm run dev    # frontend localhost:5173
npm run build                 # frontend output: build/

cd backend                    # Phase 3 backend workspace
npm install
npm run migrate && npm run seed
npm run dev                   # API on 8080
```

See `backend/README.md` for the backend quick start.

---

## Critical Files — DO NOT DELETE OR REORGANIZE WITHOUT READING

| File | Purpose |
|------|---------|
| src/lib/compliance.ts | BC SPA/BCFSA structured knowledge — Rosa corpus source |
| src/lib/strata-tool.ts | 30+ tool modules — product map |
| src/lib/marketing.ts | Facts, savings, BCFSA positioning |
| src/lib/data.ts | Mock data, API endpoints, jobs, units |
| src/lib/nav.ts | Header, breadcrumbs, and search. The marketing footer product column is chosen in `src/routes/+layout.svelte` (seven catalog links). Do not shorten `navItems` to restyle that column |
| src/lib/demo/ | Evergreen House sample (40 lots). Do not replace `src/lib/units.ts` `demoUnits` |
| src/routes/tools/wizard/+page.svelte | Building Template Wizard — 8-step onboarding (Phase 2) |
| docs/BC-STRATA-COMPLIANCE.md | Compliance markdown archive |
| docs/KIMI-HANDOFF.md | Read this first on M4 |
| docs/WORKPLAN.md | Phase tracker |
| static/icon.svg | Brand mark. `public/logo.png` was retired in v0.3.20 — do not restore it |

---

## Routes

| Path | Page |
|------|------|
| / | Dashboard — Evergreen House |
| /units | 40-lot register |
| /accounting | Operating, reserve, levy |
| /pay | E-transfer, Bitcoin, Lightning (demo destinations, not payable) |
| /tax | CRA desk (sample, not a filing) |
| /calendar | Fees, council, inspections, CRA |
| /meetings | Council, AGM, votes |
| /about | Marketing, cost savings, product stack |
| /compliance | BC compliance knowledge base |
| /roadmap | Paths, timeline, jurisdictions, and the four sheet upgrades still waiting for a pick |
| /tools | Strata Tool hub (30+ modules) |
| /tools/wizard | Building Template Wizard — 8-step onboarding |
| /docs | Framework docs index |
| /legal | Legal source library |
| /templates | Template library |
| /faq | Frequently asked questions |
| /rss | RSS feeds + API reference |
| /rss.xml | Prerendered RSS 2.0 feed |
| /spec | OpenStrata protocol spec |
| /blog | Announcements |

---

## Regulatory Positioning

**Hermes is software, not a licensed management company.**

Three paths: Licensed Brokerage Partner | Self-Managed Council | Hybrid.

See docs/BCFSA-STRATEGY.md.

---

## What Was Built (Jul 2026)

1. Full light-themed marketing site from hermes-strata-app-framework-v2.md
2. BC compliance KB (triple retention)
3. 30+ Strata Tool modules
4. Executive docs, workplan, product plan, roadmap
5. About page, supercharged homepage with graphs
6. Kimi handoff prompt
7. Brand logo integration
8. Building Template Wizard (/tools/wizard) — 8-step onboarding with JSON export
9. Satohash/OpenStrata product stack positioning

---

## Wiring the site to a council host (the env that decides everything)

Two settings have to agree with each other. Both are documented in `.env.example`
(root and `backend/`) and `docs/DEPLOYMENT.md`.

| Where | Variable | What it does |
|-------|----------|--------------|
| Frontend build (root) | `PUBLIC_API_BASE_URL` | The API base baked into the static build. Inlined at build time (v0.3.33 onward; before that only the runtime override worked). **`/` (or `same-origin`) means the page's own origin** — the one-host deployment, where `CORS_ORIGINS` is not needed (v0.3.35). |
| Frontend runtime (browser) | `localStorage['openstrata-api-base']` | Repoints a deployed site without a rebuild. Wins over the build value. |
| Backend (host) | `CORS_ORIGINS` | The **site's** origin(s) allowed to call the API from a browser. Empty = no cross-origin access at all. `*` is refused, not honoured. |
| Backend (host) | `AUTH_SECRET` | Signs session JWTs. Required. |
| Backend (host) | `PAY_LINK_SECRET` | Signs owner bill links. Optional — derived from `AUTH_SECRET` with its own label when unset. |
| Backend (host) | `INTERAC_*` | Issued by the council's **financial institution**, not by Interac. Unset = labelled rehearsal provider. |

Rule of thumb: **the build value points at the host; `CORS_ORIGINS` points at the site.**
A build pointed at a host that does not list the site's origin is a browser that
blocks every call — that is what v0.3.34 fixed on the API side.

Three shapes, pick one:

| Shape | `PUBLIC_API_BASE_URL` | `CORS_ORIGINS` |
|-------|----------------------|----------------|
| One host serves site + API | `/` | not needed |
| Site on Cloudflare, API on a tailnet/tunnel host | `https://<magicdns>:8080` | `https://openstrata.giveabit.io` |
| Nothing deployed yet | unset (demo mode) | unset |

A value that is not an absolute `http(s)` URL and not `/` / `same-origin` is
**ignored** (demo mode), so a protocol-relative `//host` can never receive a
bearer token.

## Next Actions for Kimi

1. Read `docs/KIMI-HANDOFF.md` from the top (latest session first), then `docs/ROADMAP.md` and `static/llms.txt`
2. Ingest into Obsidian MASTER-BRAIN
3. Do NOT rebuild from scratch — extend existing SvelteKit site
4. [x] Building Template Wizard live at /tools/wizard
5. [x] Evergreen House workspace live (2026-09-30). Sample data. Payment strings are not payable. Tax copy is not a filing
6. UI refinement continues. The public `/roadmap` page still offers four unpicked sheets from 2026-10-30 (bank deposit reconciliation, levy collections tied to the trust, a sale-closing turnover sheet, a reserve-fund study comparison). Wait for Cam to pick. v0.3.69 through v0.3.72 shipped outside that queue. Three further polish offers (footer translations, two columns for the leftover footer links, Pay this lot on the warning line) are in `docs/KIMI-HANDOFF.md` and are not started. Do not start either list before a pick
7. Coordinate with Satohash handoff when Cam ready
8. Do not pop the stash `stale-base layout rewrite before moving to v0.3.28`. Do not force-push `main`. Do not replace `src/lib/units.ts` `demoUnits` with the 40-lot story
9. **API host, checked 2026-12-14 (read-only):** THOR `vmi3446772` (100.77.139.2) was online. Health checks on ports 8080, 3000, and 8787 were connection refused. The OpenStrata API was not started, and production `PUBLIC_API_BASE_URL` was not set. Migration `0010` is in the repo and has passed the local database gate. It is not applied on a public host. Do not start Docker, open ufw, or publish Postgres from M3.
10. **Never paste secrets into Obsidian, this file or chat.** Environment variables are reported as *set / not set*, never as values.

---

*Give A Bit — Bitcoin sovereignty first.*


## Diligence Pack (partner + technical disclosure)
**Self-evolving.** Canonical path in-repo:
- `docs/diligence/README.md` — index
- `docs/diligence/INVESTOR-ONEPAGER.md`
- `docs/diligence/ARCHITECTURE-ONEPAGER.md`
- `docs/diligence/ASK-SHEET.md`
- Portfolio: `giveabit` → `docs/diligence/PORTFOLIO-FAMILY-OF-8.md`

Update rule: material product changes update diligence in the same change-set.
Last pack generation: 2026-07-13
