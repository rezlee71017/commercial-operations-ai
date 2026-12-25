# Rezalee delivery plan

Agreed 2026-12-24. This file is the current plan; where it differs from ROADMAP.md, this file wins.

## Goal
One connected store for a university submission: a customer has a shopping mission, one agent helps,
and the seller gets proposals from real demand and approves them. AI proposes, code checks, a human approves.

## Decisions
- Phase order: preparation, 1, 0, 2, 3, 4.
- One brain: Python handles understanding and proposals for both customer and seller. TypeScript keeps
  rules, data and execution. The move happens in phase 0; today the seller agent is still TypeScript.
- Out of scope: payments, gift cards, loyalty, returns, physical stores.
- UI: warm and distinctive, animated but calm, not "AI-looking". No always-open cart panel.

## Phases
| Phase | Deliverable | Check |
|---|---|---|
| Prep | Frozen catalog, product images (36 first), shared cards | Same image style and product card everywhere |
| 1 | Shopping mission shared by store, product page, bundles and AI | "Desk setup under $1,500, I own a monitor" ends in a valid cart |
| 0 | Live AI, Python brain, deployed online | The phase 1 story works from chat on the public URL |
| 2 | Seller loop: unmet demand, proposal, approval | Customer sees the approved offer |
| 3 | Price and stock watch, visible editable memory | A seller price change notifies the right customer |
| 4 | Scenario page, demo reset, final UI pass | Full story in about five minutes |

## Status on 2026-12-25
| Item | Status |
|---|---|
| One app shell for all store routes (no reload or jump into AI Mode) | Done, browser tested |
| Commands: quantities, budgets, several items, typos, cart edits, search | Done, unit and browser tested, no model needed |
| Phase 1: shopping mission on home, bundles, product page, drawer and AI Mode | Done, browser tested |
| Image Studio (/images), prompts, Colab notebook | Studio browser tested; notebook not run |
| `npm run dev:all`, `npm run doctor` | Tested on Linux without a model key; Windows not tested |
| Open questions answered by a live model | Not verified (needs a key) |
| Hosted database and public deployment | Not done |

## Next
1. Phase 0: deploy (web service first, then the AI service), Supabase session pooler with DB_AUTO_SETUP=true, live model check, move seller understanding to Python.
2. Phase 2: unmet demand from missions (what did not fit or was missing) feeds seller proposals; approval publishes an offer the customer sees in the mission.
3. Phase 3: price and stock watch, one visible editable memory (replaces per-screen preferences).
4. Phase 4: scenario page, demo reset, UI pass.

Note: command understanding is deterministic TypeScript so the store works without any service; Python handles open language.
