# Rezalee AI service

FastAPI + Pydantic + LangGraph service for the Rezalee customer assistant. The Next.js app is the only browser-facing bridge: the browser calls `POST /api/assistant`, and Next.js calls this service server-side. Provider credentials and the service URL stay server-side.

## Implemented surface

- Gemini (Google AI Studio) and OpenRouter provider adapters with bounded retries, timeouts, safe error messages, and provider fallback. Groq is not supported.
- Read-only shopping agent with catalog tools (`search_products`, `get_product`, `compare_products`). It never changes price, stock, seller rules, discounts, approvals, or orders.
- `GET /health` reports service status and configured provider names without exposing credentials.
- `GET /` redirects to `/docs`.
- Session and per-session memory endpoints. Memory is process-local and is lost when the service restarts; durable persistence is not implemented.
- `POST /v1/agent/run` accepts bounded text history and an identifier-only context. Product facts are re-read from the Next.js public catalog. Browser-supplied prices, stock, cost, margin, and discounts are rejected.
- Every chat response includes a `tool_trace` array. Agent responses include tool name, arguments, a concise result summary, success state, and catalog product IDs surfaced by the tool.
- OpenAPI is served at `/openapi.json`; `scripts/export_openapi.py` exports the OpenAPI document and matching TypeScript types to the web app.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/` | Redirect to `/docs` |
| GET | `/health` | Health and configured provider names |
| POST | `/v1/chat` | Provider-neutral chat; trace field is always present |
| POST | `/v1/agent/run` | Read-only catalog agent |
| POST | `/v1/sessions` | Create or retrieve a session |
| GET | `/v1/sessions/{session_id}` | Read session memory |
| PUT | `/v1/sessions/{session_id}/memory` | Replace session memory |
| DELETE | `/v1/sessions/{session_id}/memory` | Clear session memory |

The customer-safe commerce endpoints belong to the Next.js app, not this Python service:

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/customer/bundle-quote` | Recalculate a customer quote from catalog and seller rules; optional seller-authored tiers are bounded by maximum discount and minimum margin |
| POST | `/api/orders` | Demo-only checkout; re-quotes server-side, uses an idempotency key, decrements demo stock and records an order/audit event; does not collect payment |

All `/v1/*` endpoints require `X-Internal-Token` when configured. Production refuses to start serving these endpoints without `AI_SERVICE_TOKEN`. The `/health`, `/docs`, `/openapi.json`, and root redirect remain public for deployment health checks and documentation.

## Local run

```bash
cd ai-service
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env
python -m pytest -q
uvicorn app.main:app --reload --port 8000
```

Configure `app/.env.local` with the same shared token and the server-side service URL:

```dotenv
AI_SERVICE_URL=http://localhost:8000
AI_SERVICE_TIMEOUT_MS=45000
AI_SERVICE_TOKEN=the-same-secret-as-ai-service
```

Configure `ai-service/.env` with provider keys and the matching token:

```dotenv
ENVIRONMENT=development
AI_SERVICE_TOKEN=the-same-secret-as-next-app
GEMINI_API_KEY=
OPENROUTER_API_KEY=
NEXT_API_URL=http://localhost:3000
AI_SERVICE_CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

CORS is configured for local Next.js origins. Production should set `AI_SERVICE_CORS_ORIGINS` to the exact trusted origins; browser traffic should still go through the Next.js bridge.

## OpenAPI -> TypeScript contract

Run from `ai-service/` after changing Pydantic request/response models:

```bash
python scripts/export_openapi.py
```

This updates `ai-service/openapi.json` and `app/src/api/generated/ai-service.ts`. The web bridge maps its camelCase UI context into the generated snake_case service contract.

## Evaluation scenarios

`evals/scenarios.json` contains 12 scenarios covering budget limits, comparison, bundles, stock-outs, policy-violating discount requests, prompt injection, clarification, and cart context. They are scenario specifications, not a claim of live-model evaluation. No live provider calls are part of the default pytest suite.

## Current limitations

- Session memory is in-memory only. The UI also persists conversation and preference state locally per conversation; no account-backed customer identity or cross-device memory exists.
- Customer bundle quotes are validated by the Next.js customer-safe `POST /api/customer/bundle-quote` endpoint. Optional seller-authored tiers are read from the existing rules record; discounts are capped by the seller maximum and rejected when they violate minimum margin. No default discount schedule is invented. The Python AI service remains read-only and cannot grant or change discounts.
- AI output is advisory. Deterministic policy and merchant approval remain in the TypeScript service.
- The UI automatically shows deterministic offline suggestions if the service is unconfigured, unavailable, malformed, or times out.
