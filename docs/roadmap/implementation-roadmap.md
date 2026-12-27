# Rezalee roadmap (27 December 2026)

Reconciles the "Master Development Prompt" with the current code. This is a focused review, not a line-by-line audit.

## Status
| Area | Status | Notes |
|---|---|---|
| Catalog, compare, bundle builder, setup plan | REAL | 222 fixed products; 9 have photos |
| Offers: demand, proposal, rule check, human approval | REAL | Events are anonymous and local |
| Seller overview charts, customer segments, ABC analysis | SIMULATED | Sample orders, labelled |
| Reviews and Q&A | SIMULATED seed, REAL new posts | |
| Promotions | PARTIAL | Local drafts; prices do not change |
| AI Mode | PARTIAL | No durable memory or retrieval |
| Checkout, accounts, payment | MOCKED / NOT IMPLEMENTED | |
| Seller access | PARTIAL | One shared token; closed in production without it |

## Findings
1. Two AI implementations: `app/src/core/*-agent.ts` and `ai-service/`. Choose one owner (proposed: Python) before adding agents.
2. Embedded PGlite needs a persistent disk, so serverless hosting needs a hosted Postgres.
3. Rate limits are per process memory: a safety net only.
4. `/api/events` accepts anonymous events, so demand figures can be inflated.

## Product model
- Setup plan: the main goal-driven flow. Bundle builder: hand editing of the same setup.
- Ready-made sets: curated ideas. Gift finder: one guided flow.
- For you: what returns a shopper (updates, gear, preferences).
- AI Mode: a conversation that reads and changes the same plan.

## Phases
| Phase | Work | Done when |
|---|---|---|
| 1. Before hand-in (in progress) | Coherent bundle flow, segments, ABC, rate limits; next: AI Mode shares the plan, promotions linked to segments | Browser walk-through of shopper and seller journeys passes on Windows |
| 2. AI (waiting for owner direction) | One Python brain, memory, retrieval over specs and reviews, evaluation set | Rules / intent model / LLM / hybrid compared on the same labelled cases |
| 3. Data and deploy | Hosted Postgres with the same Drizzle migrations, seller login, health checks, load test | A friend can use a public link and cannot open the seller workspace |
| 4. After hand-in | Forecasting with baselines, what-if simulator, agent activity timeline, more photos | Each has a test and a stated metric |

## Database and hosting plan
- Keep PGlite for local work and tests. Use one hosted Postgres for the demo; the Next.js app stays the only writer of commerce data, and Python reads through its API.
- Candidates: Vercel (web), Render (Python), Neon or Supabase (Postgres). Check free limits and sleep behaviour on their official pages when deploying.
- LLM keys stay server-side, one account per provider, with a deterministic fallback.

## Not now
Kubernetes, queues, a separate vector database, Rust without a measured need.
