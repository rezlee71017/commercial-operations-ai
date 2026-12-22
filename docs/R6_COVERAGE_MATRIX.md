# Rezalee R6 coverage matrix (living checklist)

Purpose: one place to check that nothing from earlier chats is forgotten while Grok delivers batches.
Status labels: IMPLEMENTED + TESTED, IMPLEMENTED - NOT TESTED, PARTIALLY IMPLEMENTED, MOCK / SIMULATED, PLANNED, BLOCKED, UNVERIFIED.
"UNVERIFIED" means a worker AI claims it, but nobody has run it yet. Update the last column only after `scripts/r6/check-all.ps1` and a manual look.

## Known open issues (from the last reports)
- tsc after Grok batch A (`Category` export): FIXED in 6adc1c1; your check-all run on 2026-12-20 shows 120 pytest, tsc, lint and 293 vitest all PASS (build not run).
- Grok batch B: already applied on feat/r6-gemini; Grok did not run app tests, yours passed on 2026-12-20.
- Supabase project "Commercial Operations AI" is PAUSED (INACTIVE) as of 2026-12-20; restore it before connecting (docs/DEPLOY.md step 1).
- Product photos: only 7 of 100 fetched (Pixabay attempt). Images are the top visible problem.

## Customer side
| Item | Owner | Status | Checked by you |
|---|---|---|---|
| English-only site output, guard | Grok A / 60b331b | IMPLEMENTED + TESTED (your run: 120 pytest, 293 vitest, lint clean) | |
| Refinement detection + exclusion filter (ai-service) | c1fc326 | IMPLEMENTED + TESTED (your run) | |
| Scenario packs / Shop by Need (7 needs) | Grok B + r7b | IMPLEMENTED + TESTED (data/needs.ts, builds Saver/Balanced/Pro on the 160-product catalog); UI not visually checked | |
| Budget Guard (budget is a hard ceiling; over-budget quote blocks Add) | Grok B | EXISTS IN CODE (bundle-builder, BundleSection); builder budget limit covered by existing tests; UI not visually checked | |
| Customer quote with real cost, seller tiers, margin rule | Grok B | EXISTS IN CODE (core/customer-quote.ts) with its own tests; part of the 324 passing | |
| Light theme tokens (light is default, dark via data-theme) | Grok B | EXISTS IN CODE (rezalee.css); not visually checked | |
| Bundle builder: customer never grants discounts, rules come from seller | verify after B | UNVERIFIED | |
| Cart / checkout reliability, persistence of theme/cart/product state | verify after B | UNVERIFIED | |
| Compare section | verify after B | UNVERIFIED | |
| Shop by Need, Quick Start Quiz, Upgrade Finder | r7b | IMPLEMENTED + TESTED (logic and server-render smoke); not clicked in a browser | |
| Gift Finder | r7c | IMPLEMENTED + TESTED (logic and server-render smoke); not clicked in a browser | |
| Decision Verdict, Good/Better/Best, Deal-breaker brands, spec glossary | r7b (+ existing Saver/Balanced/Pro) | IMPLEMENTED + TESTED (logic and server-render smoke); not clicked in a browser | |
| Setup Gap Detector (conflicts + missing complements) | r7b | IMPLEMENTED + TESTED; shown inside the bundle builder | |
| Price/stock alerts | existing | IMPLEMENTED on this device only (no server notifications) | |
| My Setup (owned products kept on this device, gaps, upgrades) | r7c | IMPLEMENTED + TESTED (logic and server-render smoke); not clicked in a browser | |
| Setup guide after purchase | not assigned | PLANNED | |

Advice: for the demo, pick 3-4 of the PLANNED items that reuse the same engine (needs -> packs -> verdict) instead of all of them.

## AI
| Item | Owner | Status | Checked by you |
|---|---|---|---|
| NLU intent model (96% on 26 sentences) | done on feat/nlu | IMPLEMENTED + TESTED (your run) | |
| AI Mode as a full workspace (Alibaba-style, switch in and out) | not clearly assigned | UNVERIFIED | |
| Site chat calling the live assistant API (not only deterministic matching) | wired: chatAdapter -> /api/assistant -> ai-service /v1/agent/run | IMPLEMENTED + TESTED locally without an LLM key (deterministic path, 2026-12-20); LLM answers NOT TESTED live | |
| Memory & Context panel redesign | not assigned | PLANNED | |
| Bundles proposed through the chat | not clearly assigned | UNVERIFIED | |

## Seller side
| Item | Owner | Status | Checked by you |
|---|---|---|---|
| Charts / analytics (recharts dashboard, Analytics tab, AI Hub) | existing code | EXISTS IN CODE; not reviewed in this batch | |
| Rules page with real effect on the storefront | Grok C | PLANNED | |
| Merge Catalog + Inventory under one name | Grok C | PLANNED | |
| Settings for seller and buyer | Grok C | PLANNED | |

## Data, images, logo
| Item | Owner | Status | Checked by you |
|---|---|---|---|
| Catalog with prices, specs, stock | done | IMPLEMENTED + TESTED (local API returned 160 products in 12 categories) | |
| Every product has its own image (160 products, 9 have one) | Claude: Gemini workflow + importer | IMPLEMENTED (importer tested on synthetic images); real images PLANNED, see docs/IMAGE_PLAYBOOK.md | |
| Logo | accepted 2026-12-14 | IMPLEMENTED | |

## Database and live demo
| Item | Owner | Status | Checked by you |
|---|---|---|---|
| Migration 0003 (bundles, bundle_items, demand_events, orders.bundle_id) | feat/db-prep 7256982 | IMPLEMENTED (tsc clean, 289 vitest on that branch); not confirmed merged into the R6 branch | |
| Live Supabase connection (DATABASE_URL) | Claude track | PLANNED: project is paused, steps in docs/DEPLOY.md | |
| One hosted live demo (site + ai-service + DB) | Claude track | PARTIALLY IMPLEMENTED: Dockerfiles, Hugging Face deploy script (dry run tested), keep-warm workflow, deploy-check; hosting NOT RUN. Vercel blocked (phone code), Render API needs a card | |
| AI answer rules (grounding, trade-offs, exact prices) in the agent prompt | Claude | IMPLEMENTED (tests pass); effect on live answers NOT MEASURED | |
| Multi-provider LLM (Gemini, Groq, Cerebras, Mistral, OpenRouter) with automatic failover and cooldown | Claude | IMPLEMENTED + TESTED offline (132 pytest, simulated providers); NOT TESTED against the real APIs | |

## Delivery
| Item | Owner | Status | Checked by you |
|---|---|---|---|
| Branch cleanup, one combined zip | Claude track, when you say | PLANNED | |
| PDF for the two courses, demo video | Claude track, last | PLANNED | |

## Rules for every worker delivery
1. Versioned zip name (`_v1`, `_v2`), never overwrite an older version.
2. A short changes list: files added, changed, removed.
3. Test status per part using the labels above.
4. Commit/push commands at the end of the batch.
