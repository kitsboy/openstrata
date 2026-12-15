# Session Summary — 2026-12-14

**Chat Topic:** This chat shipped four site releases, v0.3.69 through v0.3.72, so the demo tells the truth about the CAD/BTC figure, custody, and the pay dock, and the marketing footer is tight and professional.

**Key Things We Did:**

- Reviewed `0419c50` and shipped the follow-through as site v0.3.69 (`141451c`): one CAD/BTC store, sample vs host labels, custody copy that matches today.
- Shipped v0.3.70 (`825a395`): a dated mempool.space CAD spot labelled Market, a pitch walk that stays still until Play, a pay dock that scrolls inside itself, and a stored quote rate (migration `0010`).
- Shipped v0.3.71 (`f17e2fa`): pay-dock and checkout-rail copy in all nine locales, both footers tightened, and a read-only check that THOR is online while the API ports refuse connections.
- Shipped v0.3.72 (`0ca614c`): the do-not-send line sits under the pay dock in sentence case, and the marketing footer columns end together.
- Upgraded Ego Lite, re-read the skill guide, and saw no further update notice.
- Production https://openstrata.giveabit.io reported `openstrata-version` `0.3.72` after that push. CI `49439059441` succeeded.

**What We Finished:**

- Site v0.3.69, v0.3.70, v0.3.71, and v0.3.72 are on `main` and deployed. Backend API remains v0.3.28.
- The pay warning is out of the scrolling chips at every width. The marketing footer product column is the seven home links. Docs, About, Pitch, and Roadmap sit in Resources. The other destinations stay in one row underneath.
- This goodbye writes the handoff for the whole chat.

**What We Are Still Aiming to Finish:**

- Three polish offers, not started. Wait for a pick.
  1. Catalog keys so Docs, About, Pitch, and Roadmap translate in the marketing footer the way the seven product links already do.
  2. Fold the nine leftover footer links into two short columns under Resources, so a phone does not get one ragged row. Do not drop a link.
  3. At 390px, put “Pay this lot” on the warning line so the pay action is visible without a sideways scroll.
- Four sheet offers from 2026-10-30, still unpicked: bank deposit reconciliation, levy collections tied to the trust, a sale-closing turnover sheet, and a reserve-fund study comparison. The public `/roadmap` page still lists these four. Do not start them until Cam picks.
- Native-speaker review of the catalog drafts. BC legal and financial review. Field Core Web Vitals (no LCP/INP/CLS baseline exists; do not invent numbers).
- A public API host, only when Cam deliberately opens it. On 2026-12-14 THOR `vmi3446772` (100.77.139.2) was online and ports 8080, 3000, and 8787 refused connections. Migration 0010 is in the repo and passed the local database gate. It is not applied on a public host.
- One-key-per-line locale files. Leave the jammed lines alone until that pass is chosen.

**Update / Status:**

As of 2026-12-14 the live site is v0.3.72 and the API package is v0.3.28. Pushing `main` deploys the Cloudflare Pages site only. The self-hosted API stays Tailscale-only and was not started. Translations are drafts. Historical pay receipts keep the rate they locked, including $135,820. The sample CAD/BTC figure remains 96,500 and is used only when a host or market feed does not answer. Ego Lite was upgraded in this chat; do not upgrade again unless a new notice appears.

**Key Decisions / Notes:**

- Do not put the do-not-send chip back in the scroll row. Always-under avoids a flicker at the overflow edge and keeps the sentence in sentence case. The “Pay fees” eyebrow stays uppercase.
- Do not change `navItems`. Breadcrumbs and search share that list. The footer split lives in `src/routes/+layout.svelte`.
- Docs, About, Pitch, and Roadmap in the marketing footer still use the header’s English labels on purpose.
- A market spot is never badged live. The green dot is only for a signed-in session. The pitch walk does not run over a host or market figure.
- Do not publish Postgres, open ufw, start Docker on THOR, create a Cloudflare tunnel, or set production `PUBLIC_API_BASE_URL` from this machine.
- M3 is code only. Do not edit `~/MASTER-BRAIN/` or the Obsidian vault from this Mac. Kimi and Obsidian are on THOR.
- Do not rewrite older changelog bodies. v0.3.68 still says “0% custody, always” because that was the copy then. v0.3.70’s note still says the pay-dock labels were English because that was true then.

**Mission Tie-in:**

OpenStrata stays a Give A Bit tool: a council can see Bitcoin and Lightning beside fiat, the demo never asks anyone to send funds, and the words on the page match what the software actually does today. That is sovereignty with an honest label.

**Next for Kimi:** Read `docs/KIMI-HANDOFF.md` from the top. Integrate this summary into MASTER-BRAIN, the Kanban, and the Obsidian vault on THOR. Educate Hermes. Use the giveabit-project-handoff skill. Confirm what you integrated. Do not rebuild the site. Do not open the public API.
