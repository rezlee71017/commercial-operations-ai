# Phase 00: audit and engineering map

Baseline: `2ba6d4e`. A focused review of the main paths, not a line-by-line audit of every file.

## Architecture
| Layer | Where | Role |
|---|---|---|
| Storefront and seller UI | `app/src/design/rezalee/` | One client app (`RezaleeApp.tsx`) mounted in `app/src/app/(figma)/layout.tsx` |
| Older dashboard pages | `app/src/app/(legacy)/` | `/inventory`, `/orders`, `/workflow`; a cleanup candidate |
| API | `app/src/app/api/` | Public: products, offers, quote, orders, assistant, events. Operator: `operator/*`, run decisions |
| Rules | `app/src/core/policy.ts`, `customer-quote.ts` | Stock, margin, discount, totals |
| Data | `app/src/db/` | Drizzle; embedded PGlite locally |
| AI service | `ai-service/app/` | FastAPI, LangGraph agent, local intent model, provider failover |

## How a chat message is answered
`AIChat.send` tries in order: AI Mode skills (`ai-skills.ts`), store commands (`chat-actions.ts`),
catalog questions (`answers.ts`), the browser intent model, then `POST /api/assistant` with an offline
catalog fallback (`chatAdapter.ts`).

## Fixed in this phase
| Priority | Problem | Fix |
|---|---|---|
| P0 | Chat read "under $1,200" as $1; "upgrade to 4k" became a $4 limit | One budget reader (`understand.ts`) |
| P0 | "under 100 w" was read as a $10 budget | Measurements are never split into money |
| P0 | Offline chat had no monitor, phone or tablet category and returned unrelated cheap items | Uses the store taxonomy |
| P1 | "how do I save money on these?" and "don't save these" wrote to the shopping plan | Only a save request writes |
| P1 | No pairing for any laptop | Falls back to recorded specifications, relevant product types only |
| P1 | Python intent model read "for 2 laptops" as $2 | Money needs a money word or sign |
| P2 | Build and pages depended on Google Fonts | Fonts are self-hosted |
| P2 | No health endpoint for hosting | `GET /api/health` |
| P3 | Node DEP0190, image and scroll warnings, sklearn deprecation, template redirects to missing pages | Removed |

## Open items
| Priority | Item | Planned |
|---|---|---|
| P1 | Seller promotions are local drafts and do not change prices | Phase 02 |
| P1 | The Python agent has no tools for cart analysis, pairing, tiers, gifts or lists | Phase 01 |
| P1 | No compatibility tool in the Python agent; the rules live only in TypeScript | Phase 01 |
| P1 | Seller access is one shared token; there is no login | Phase 05, before a public link |
| P2 | Two AI implementations (`app/src/core/*-agent.ts` and `ai-service/`) | Phase 03 |
| P2 | Rate limits are per process and trust `x-forwarded-for` | Phase 05 |
| P2 | `community_posts` and `community_votes` lack row level security | Deferred with database work; matters only on Supabase |
| P3 | Dependabot alert #1: esbuild under drizzle-kit, development only | Deferred; do not run `npm audit fix --force` |

## Next phases
- **01 Customer intelligence:** shared compatibility data for both languages, agent tools for the AI Mode skills,
  an upgrade advisor for owned gear, price watch and history (labelled demo data).
- **02 Seller intelligence:** promotions that reach the quote after approval, inventory and sales analysis,
  an action list with approve or reject.
