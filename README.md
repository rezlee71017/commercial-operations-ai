# Rezalee — AI-native commerce and operations

An AI-assisted commerce platform with two connected experiences on one catalog and one rule set:

- **Customer:** an AI shopping assistant that finds, compares and combines consumer-electronics products.
- **Merchant:** an operations copilot that proposes bundles, checks them against business rules, and executes only after a human approves.

> **Principle: the AI proposes and explains; deterministic code validates and executes.**
> Prices, stock, margins, discount limits, approvals and execution results never come from a language model.

Built as a university project (AI course and software analysis and design course). Seeded catalog, customer profiles, sample reviews and historical examples are synthetic; their provenance is disclosed in the About panel. Live commercial KPIs exclude synthetic and simulated checkout records.

## Status

A feature is marked done only when it is implemented **and** tested. The repository owner reported a previous verified baseline of 236 Vitest tests and 52 pytest tests, with TypeScript clean, lint 0 errors / 5 warnings and a successful Next.js build. These counts are historical and must be rerun after applying any patch; no live provider call is part of the automated test suite.

| Area | Status |
|---|---|
| Policy engine (stock, compatibility, max discount, min margin) | Done, unit tested |
| Workflow runner with recorded events, saved runs, audit log | Done, tested |
| Approve / reject with one transactional execution (stock and order) | Done, tested |
| Customer API (`/api/products`, `/api/run` stream) with cost and margin redacted | Done, tested |
| Operator API (summary, inventory, rules, orders, audit) behind a token | Done, tested; real merchant login not built |
| Follow-up questions (`previousRunId`), clarification replies (`needs_input`) | Done, tested |
| TypeScript tool-using agent with Gemini, OpenRouter fallback | Done, tested with mocks. `npm run check:llm` passed live for Gemini (key, model list, generation, tool calling); **OpenRouter has not been checked live yet** |
| Provider connection check (`npm run check:llm`) | Done, tested with mocks; run it with your keys |
| Python AI service: providers, router, read-only LangGraph shopping agent, FastAPI | Done, tested with mocks |
| `POST /api/assistant`: web app to Python service to catalog tools (rate limited, token protected) | Done. Tested with mocks and once end to end locally with a scripted model. **Not yet run with a live model through the Python service** |
| Agent evaluation harness (`npm run eval:agent`) | Done. Recorded runs: best 9 pass and 4 inconclusive, latest 3 pass and 9 inconclusive (free-tier limits). Inconclusive is never counted as a pass; reliability is **not** proven yet |
| Website mounted at `/` (Rezalee storefront, AI Mode, compare, simulated cart, merchant workspace) | Storefront reads `/api/products` with a local catalog fallback; AI Mode calls `/api/assistant` with deterministic fallback; seller copilot streams `/api/run`; seller order list and AI Hub use operator APIs; local quote/return previews and browser-local demand analytics are available. Full visual and runtime verification is still required after applying this delivery |
| Supabase hosted database | Code path exists (`DATABASE_URL`); not connected to a real project |
| Merchant/customer authentication | Not implemented; the current merchant entry is a preview gate, not authentication |
| Cart and checkout | Simulated cart and checkout flow; no real payment or fulfilment order |
| Persisted demand events and customer-readable approved-bundle feed | Data needs documented in `app/src/design/rezalee/DATA_NEEDS.md` |
| RAG (documents, policies), Ragas evaluation and full agent-side compatibility reasoning | Planned |

## Architecture

```mermaid
flowchart LR
  UI[Rezalee website] --> API
  subgraph Web[Next.js app]
    API[API routes] --> RUN[Workflow runner]
    RUN --> AGENT[TS tool-using agent]
    RUN --> POLICY[Policy engine]
    RUN --> EXEC[Approval and execution]
    EXEC --> DB[(Postgres: PGlite local, Supabase later)]
    RUN --> DB
  end
  AGENT --> PROV{{Gemini, then OpenRouter}}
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
| `docs/` | API reference, decision records, Figma integration and Figma Make prompts, Supabase notes |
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

From the repo root the same commands are available as `npm run dev`, `build`, `lint`, `test` and `typecheck` (they delegate to `app/`); run `npm run install:app` once first. The canonical UI lives in `app/src/design/rezalee`; older exports are under `archive/` (see `archive/MANIFEST.md`).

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
python -m pytest                     # 34 tests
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
The baseline and the B/C comparison are not built yet.

## Roadmap

1. Define the API contract (typed endpoints and schemas) shared by the website, the Python service and the database.
2. Connect the Rezalee website to the API (products first, then the chat, the run stream and approvals); the server owns catalog, price and stock.
3. Run the Python service with a live model (Gemini, then OpenRouter) and measure it with an evaluation set.
4. Authentication (merchant login first), then Supabase for real.
5. Comparison, compatibility and bundle tools in the Python agent; RAG with pgvector; Ragas evaluation.
6. Evaluation set of 20 to 30 scenarios, baseline comparison, deployment, final documentation.

## Documentation

- `docs/api.md`: endpoints, auth rules, status
- `docs/decisions/`: why things are built the way they are (0006 covers the Python service and providers)
- `docs/figma-integration.md` and `docs/figma/figma-make-prompts.md`: website rules and redesign prompts
- `docs/supabase.md`: hosted database notes
