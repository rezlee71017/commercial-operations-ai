# Rezalee R6 coverage matrix (living checklist)

Purpose: one place to check that nothing from earlier chats is forgotten while Grok delivers batches.
Status labels: IMPLEMENTED + TESTED, IMPLEMENTED - NOT TESTED, PARTIALLY IMPLEMENTED, MOCK / SIMULATED, PLANNED, BLOCKED, UNVERIFIED.
"UNVERIFIED" means a worker AI claims it, but nobody has run it yet. Update the last column only after `scripts/r6/check-all.ps1` and a manual look.

## Known open issues (from the last reports)
- tsc failed after Grok batch A: `contract.ts` lost `export type Category = { id: string; name: string };` (reported 2026-12-19). Confirm fixed.
- Grok batch B: app `tsc`, lint and vitest were NOT TESTED by Grok (no node_modules there).
- Product photos: only 7 of 100 fetched (Pixabay attempt). Images are the top visible problem.

## Customer side
| Item | Owner | Status | Checked by you |
|---|---|---|---|
| English-only site output, guard | Grok A / 60b331b | IMPLEMENTED + TESTED (your run: 120 pytest, 293 vitest, lint clean) | |
| Refinement detection + exclusion filter (ai-service) | c1fc326 | IMPLEMENTED + TESTED (your run) | |
| Scenario packs (e.g. gaming starter packs) | Grok B | UNVERIFIED | |
| Budget Guard | Grok B | UNVERIFIED | |
| quoteBundle with real cost/category/compatibility | Grok B | UNVERIFIED | |
| Light theme tokens (tokens only, not a full light redesign) | Grok B | UNVERIFIED | |
| Bundle builder: customer never grants discounts, rules come from seller | verify after B | UNVERIFIED | |
| Cart / checkout reliability, persistence of theme/cart/product state | verify after B | UNVERIFIED | |
| Compare section | verify after B | UNVERIFIED | |
| Shop by Need, Quick Start Quiz, Upgrade Finder, Gift Finder | not assigned | PLANNED | |
| Decision Verdict, Good/Better/Best, Deal-breaker filters, spec glossary | not assigned | PLANNED | |
| My Setup, Setup Gap Detector, price/stock alerts, setup guide | not assigned | PLANNED | |

Advice: for the demo, pick 3-4 of the PLANNED items that reuse the same engine (needs -> packs -> verdict) instead of all of them.

## AI
| Item | Owner | Status | Checked by you |
|---|---|---|---|
| NLU intent model (96% on 26 sentences) | done on feat/nlu | IMPLEMENTED + TESTED (your run) | |
| AI Mode as a full workspace (Alibaba-style, switch in and out) | not clearly assigned | UNVERIFIED | |
| Site chat calling the live assistant API (not only deterministic matching) | not clearly assigned | UNVERIFIED (run probe.ps1 to see where chatAdapter is wired) | |
| Memory & Context panel redesign | not assigned | PLANNED | |
| Bundles proposed through the chat | not clearly assigned | UNVERIFIED | |

## Seller side
| Item | Owner | Status | Checked by you |
|---|---|---|---|
| More charts / analytics, simpler console | Grok C | PLANNED (batch not delivered) | |
| Rules page with real effect on the storefront | Grok C | PLANNED | |
| Merge Catalog + Inventory under one name | Grok C | PLANNED | |
| Settings for seller and buyer | Grok C | PLANNED | |

## Data, images, logo
| Item | Owner | Status | Checked by you |
|---|---|---|---|
| 100 products with prices, specs, stock | done (unified catalog) | IMPLEMENTED + TESTED (API returned 100) | |
| Every product has its own real-looking image | Grok C writes manifest only | BLOCKED: no working image source yet | |
| Logo | accepted 2026-12-14 | IMPLEMENTED | |

## Database and live demo
| Item | Owner | Status | Checked by you |
|---|---|---|---|
| Migration 0003 (bundles, bundle_items, demand_events, orders.bundle_id) | feat/db-prep 7256982 | IMPLEMENTED (tsc clean, 289 vitest on that branch); not confirmed merged into the R6 branch | |
| Live Supabase connection (DATABASE_URL) | Claude track | PLANNED | |
| One hosted live demo (site + ai-service + DB) | Claude track | PLANNED, biggest delivery risk | |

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
