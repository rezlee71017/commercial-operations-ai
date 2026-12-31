# Rezalee — AI-native commerce and operations

An AI-assisted commerce platform with two connected experiences on one catalog and one rule set:

- **Customer:** an AI shopping assistant that finds, compares and combines consumer-electronics products.
- **Merchant:** an operations copilot that proposes bundles, checks them against business rules, and executes only after a human approves.

> **Principle: the AI proposes and explains; deterministic code validates and executes.**
> Prices, stock, margins, discount limits, approvals and execution results never come from a language model.

Built as a university project (AI course and software analysis and design course). Seeded catalog, customer profiles, sample reviews and historical examples are synthetic; their provenance is disclosed in the About panel. Live commercial KPIs exclude synthetic and simulated checkout records.

## Status

"Done" means implemented **and** covered by automated tests. It does not mean checked by hand in a browser.

| Area | Status |
|---|---|
| Policy engine (stock, compatibility, max discount, min margin) | Done |
| Workflow runner, saved runs, audit log, approve/reject with transactional execution | Done |
| Storefront, compare, bundle builder, demo cart, merchant workspace | Done; full browser pass pending |
| Needs engine (Shop by Need, quiz, verdict, setup check, upgrade finder), Gift Finder, My Setup | Done; full browser pass pending |
| TypeScript agent and Python LangGraph service with provider failover | Done, tested with mocks; live reliability not measured yet |
| Agent tools for cart review, pairing, tiers, gifts, shopping lists, upgrades and compatibility | Done, unit tested; not yet tried with a live model |
| Upgrade advice in AI Mode, price history (sample data, labelled) | Done |
| Hosted database (Supabase Postgres) | Code and migrations ready; data not loaded yet |
| Seller action center (restock and slow stock, forecast backtested on order history), approved time-limited promotions that change checkout prices | Done, unit tested; order history is sample data |
| Evaluation: keyword baseline and policy-gate counts | Harness done; no live model numbers recorded yet |
| Demand signals, seller demand view, bought-together pairs, starter packs, setup guide | Done, unit tested; browser pass pending |
| AI Mode | Basic version; memory, distinct quick starts and uploads planned |
| Reviews, Q&A, seller inbox, overview charts | Done; sample data is labelled |
| Product images | 9 of 222 products have photos; the rest to be generated (`notebooks/product_images_colab.ipynb`, not yet run) |
| Merchant/customer accounts, real payments | Not built |
| Public deployment | Not done |

Plan and priorities: [`docs/ROADMAP.md`](docs/ROADMAP.md). Known limits: [`docs/KNOWN_ISSUES.md`](docs/KNOWN_ISSUES.md).

## Architecture

```mermaid
flowchart LR
  UI[Rezalee website] --> API
  subgraph Web[Next.js app]
    API[API routes] --> RUN[Workflow runner]
    RUN --> AGENT[TS tool-using agent]
    RUN --> POLICY[Policy engine]
    RUN --> EXEC[Approval and execution]
    EXEC --> DB[(Postgres: PGlite local, Supabase hosted)]
    RUN --> DB
  end
  AGENT --> PROV{{LLM providers with failover}}
  subgraph Py[Python AI service]
    FAPI[FastAPI] --> LG[LangGraph shopping agent]
    LG --> PR[Provider router]
  end
  LG -->|public catalog, read only| API
  PR --> PROV
  API -->|POST /api/assistant| FAPI
```

The customer and seller UI use the existing API boundaries; provider and end-to-end runtime readiness still depend on environment configuration and local verification.

Safety boundaries: customer data never contains purchase cost or margin (`core/public.ts`, `core/redact.ts`);
stock and orders change only in `decideRun` after the rules are re-checked; model output is validated (zod, Pydantic);
the Python agent is read-only and enforces a customer's budget inside its tools.

## Repository layout

| Path | What is there |
|---|---|
| `app/` | Next.js web app: `src/core` (policy, agent, providers), `src/db` (Drizzle, execution), `src/app/api` (routes), `src/design/rezalee` (Rezalee UI) |
| `ai-service/` | Python service (FastAPI, Pydantic, LangGraph): see its README |
| `docs/` | Roadmap, API reference, decision records, deploy and image guides |
| `notebooks/` | Colab notebook for product images |
| `scripts/` | Image import and check tools |
| `eval/` | Recorded agent evaluation results and `eval_history.py` (summary across the recorded runs) |
| `.github/` | GitHub Actions workflow (typecheck, lint, tests, build, pytest) and Dependabot config |
| `AGENTS.md` | Rules for anyone (human or AI) changing this repo |

## Quick start

Requirements: Node.js 20+, Python 3.11+ (only for the AI service).

```bash
# Web app with the built-in mock AI (no keys needed; on Windows PowerShell use Copy-Item instead of cp)
cd app
npm ci
cp ../.env.example .env.local        # then set LLM_MODE=mock to run without keys
npm run db:setup                     # local database in app/.data
npm run dev                          # http://localhost:3000
npm test                             # Vitest suite
```

From the repo root the same commands are available as `npm run dev`, `build`, `lint`, `test` and `typecheck` (they delegate to `app/`); run `npm run install:app` once first. The canonical UI lives in `app/src/design/rezalee`.

With real providers, put keys in `app/.env.local` (never commit them) and check them:

```bash
npm run check:llm                    # both providers that have a key
npm run check:llm -- gemini          # only Google AI Studio
npm run check:llm -- openrouter      # only OpenRouter
npm run eval:agent                   # scenario evaluation against the live model
```

Python service:

```bash
cd ai-service
python -m venv .venv
source .venv/bin/activate            # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -e ".[dev]"
python -m pytest                     # unit tests
uvicorn app.main:app --reload --port 8000
```

## Configuration

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Google AI Studio key and model (default `gemini-3.5-flash-lite`) |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OPENROUTER_FALLBACK_MODELS` | OpenRouter key; default model is the `openrouter/free` router |
| `LLM_PROVIDER=openrouter` | Use OpenRouter only (default: Gemini with OpenRouter as fallback when its key is set) |
| `LLM_MODE=mock`, `AGENT_MODE=tools` | Built-in test double; tool-using agent mode |
| `DATABASE_URL` | Hosted Postgres (for example Supabase pooler). Empty means the local database |
| `OPERATOR_TOKEN` | Required in production for operator endpoints |
| `AI_SERVICE_TOKEN`, `NEXT_API_URL`, `LLM_PROVIDERS` | Python service: shared secret, where the web app lives, provider order |

Free-tier limits: OpenRouter free models allow about 20 requests per minute and a small daily cap, and free model ids rotate.
Gemini free-tier limits change often. Neither is production-grade; re-check before relying on them and send only synthetic data.

## Research question (AI course)

> Does a deterministic constraint layer on top of an LLM agent remove invalid commercial actions without reducing recommendation quality?

Compared systems: (A) a non-LLM baseline, (B) an LLM agent without the policy layer, (C) an LLM agent with the policy layer.
How to run it (from `app/`):

```bash
EVAL_SYSTEM=baseline npm run eval:agent   # A: keyword rules, no language model
npm run eval:agent                        # live Gemini (needs GEMINI_API_KEY)
```

Every run also reports the gate numbers: how many proposed bundles break a store rule, i.e. what would go through without the final policy gate (B) and is blocked with it (C). The gate never edits a proposal, so it cannot change the quality of a valid one. Limits: the live agent can already read the rules through its tools, so B is "no final gate", not "no knowledge of the rules"; 13 scenarios are too few for statistical claims; no live Gemini numbers are recorded in this repository yet.

## Documentation

- [`docs/ROADMAP.md`](docs/ROADMAP.md): what is next
- `docs/api.md`: endpoints and auth rules
- `docs/decisions/`: why things are built the way they are
- `docs/supabase.md`, `docs/DEPLOY.md`: database and hosting notes
- `docs/IMAGE_PROMPTS.md`: product image prompts
