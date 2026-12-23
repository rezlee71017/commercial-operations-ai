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

## AI Mode
| Item | Status |
|---|---|
| Add and remove by command, compare side by side, cart review, "Ask AI about this cart" | Done: unit tests and a local browser run, no model needed |
| "What Rezalee knows about you" panel with reasons and forget | Partly (Memory & Context panel); redesign in phase 3 |
| Open questions answered by a live model | Not verified |
