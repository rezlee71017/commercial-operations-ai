# R2-B1 Report — Integration + Customer Side + AI Mode

## Delivery status

**Batch status: IMPLEMENTED-UNTESTED** means source changes and tests were added, but the complete project test/build toolchain was unavailable in this runtime. A successful syntax parse or limited FastAPI smoke check is not a substitute for the real project checks.

### Integration

| Item | Status | Notes |
|---|---|---|
| `chatAdapter` -> `/api/assistant` -> Python `/v1/agent/run` | IMPLEMENTED-UNTESTED | Same-origin browser call; server-only service URL/token; 45s bridge timeout and 48s client timeout. |
| Typed API error/result shape and deterministic fallback | IMPLEMENTED-UNTESTED | HTTP/provider/timeout/malformed response falls back to deterministic matcher; user Stop aborts. |
| Identifier-only context validation | IMPLEMENTED+TESTED | Pydantic smoke passed history/ID caps and browser price/stock field rejection. Agent catalog re-resolution itself remains untested without LangGraph. |
| Python `/`, `/health`, CORS | IMPLEMENTED+TESTED | Root redirect, docs, health and CORS preflight passed a FastAPI smoke check. LangGraph was stubbed only for module import; no agent graph was called. |
| Session + memory endpoints | IMPLEMENTED+TESTED | Create/read/update/clear and extra-field rejection passed a FastAPI smoke check; process-local only, not durable. |
| Structured tool trace | IMPLEMENTED-UNTESTED | `tool`, `inputs`, `result_summary`, `product_ids`, `ok`; response field exists even when empty. |
| Gemini + OpenRouter abstraction | IMPLEMENTED-UNTESTED | Existing provider adapters/router retained; no Groq; no live provider call in this batch. |
| OpenAPI -> TypeScript types | IMPLEMENTED+TESTED | Export generated the OpenAPI JSON and TS contract with a temporary LangGraph import stub; rerun in the real service environment before changing schemas. |
| 12 evaluation scenarios | IMPLEMENTED-UNTESTED | Scenario specifications added; no live scoring/evaluation runner executed. |

### Customer side + AI Mode

| Item | Status | Notes |
|---|---|---|
| Full AI Mode workspace and back-to-store | IMPLEMENTED-UNTESTED | Existing full-screen mode retained; header entry, back action, mobile history drawer, context drawer. |
| Conversations: create, auto-title, rename, delete, reload persistence | IMPLEMENTED-UNTESTED | Local persisted state; not account-backed. |
| Memory & Context drawer | IMPLEMENTED-UNTESTED | Budget, categories, brands, cart, viewed and compared IDs; preferences editable/removable per conversation. Explicit budget phrases are stored in integer cents; no inferred preferences. |
| Product cards, Add, Compare, View details | IMPLEMENTED-UNTESTED | Actions use shared app state; Add is pending-gated and stock-checked. |
| “Why this product” and budget marker | IMPLEMENTED-UNTESTED | Reasons are deterministic and sourced from catalog price, stock, brand/category preferences, and recorded specs. |
| Suggestion chips, tool-trace chips, Stop, loading, Retry/error | IMPLEMENTED-UNTESTED | No fake streaming. Offline fallback is visibly labeled. |
| Ask AI about this product | IMPLEMENTED-UNTESTED | Product detail opens AI Mode with the product ID in context. |
| Seller-rule bundle quote | IMPLEMENTED-UNTESTED | New customer quote endpoint validates server-side. Customer discount is never accepted; applied discount is 0%, seller cap is read-only. |
| Attribute-aware compare | IMPLEMENTED-UNTESTED | Existing same-kind compare behavior retained; compare sharing from chat is PLANNED. |
| Cart reliability | IMPLEMENTED-UNTESTED | Fixed stale-cart closure after async quote; added operation gate, pending state, stock cap, and reducer tests. |
| Real checkout/payment/order | MOCK | Existing “Prepare demo checkout” remains a demo notice; no order is placed. |
| Durable cross-device customer memory | PLANNED | Session memory is currently process-local; UI preference state is local-only. |

## Files changed or added

See `MANIFEST.txt` at the archive root for the exact repo-root-relative file list and purpose. No files were deleted; `DELETIONS.txt` is therefore not included.

## Verification results — actual runtime output

### Passed

```text
Python compileall: PASS
```

```text
FastAPI smoke: PASS (root redirect, /docs, /health, session create/read/update/clear, memory validation, CORS preflight)
LangGraph note: imported with a temporary module stub; agent graph execution was NOT tested.
```

```text
Pydantic contract smoke: PASS (history cap, context field rejection, aggregate ID cap, session memory)
```

```text
OpenAPI export: PASS (6 documented paths, 17 schemas; TS contract generated)
Import note: LangGraph import was temporarily stubbed only for schema export; runtime graph was not exercised.
```

```text
TypeScript syntax parse: 21/21 files passed
```

### Not passed / not run because dependencies were unavailable

The project `app/node_modules` directory was absent. The following commands were run and could not execute the actual checks:

```text
$ tsc --noEmit --pretty false --skipLibCheck
exit 2
error TS2307: Cannot find module 'next/server' or its corresponding type declarations.
error TS2307: Cannot find module 'react' or its corresponding type declarations.
error TS2307: Cannot find module 'zod' or its corresponding type declarations.
... cascading missing React/Node/Vitest/Next declarations ...
```

```text
$ npm run lint
sh: 1: eslint: not found
exit 127
```

```text
$ npm test -- --reporter=dot
sh: 1: vitest: not found
exit 127
```

```text
$ npm run build
sh: 1: next: not found
exit 127
```

Python unit tests could not collect because the installed Python environment does not contain LangGraph:

```text
$ python -m pytest -q
ImportError while loading conftest
ModuleNotFoundError: No module named 'langgraph'
exit 2
```

The 153 web tests and 34 Python tests are the user-confirmed baseline results for commit `774be1d`; they were not re-run in this runtime. New tests were added but are **not claimed as passed**. No live Gemini or OpenRouter call was made.

## Exact apply and verify commands

Apply from the repository root:

```bash
unzip -o rezlee-r2-b1-integration-customer-v1.zip -d .
```

Set `app/.env.local` (use the same secret in both services):

```dotenv
AI_SERVICE_URL=http://localhost:8000
AI_SERVICE_TIMEOUT_MS=45000
AI_SERVICE_TOKEN=replace-with-a-long-random-secret
```

Set `ai-service/.env`:

```dotenv
ENVIRONMENT=development
AI_SERVICE_TOKEN=replace-with-the-same-secret
GEMINI_API_KEY=
OPENROUTER_API_KEY=
NEXT_API_URL=http://localhost:3000
AI_SERVICE_CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

Install and run the Python service:

```bash
cd ai-service
pip install -e ".[dev]"
python scripts/export_openapi.py
python -m pytest -q
uvicorn app.main:app --reload --port 8000
```

In another terminal, run the web app:

```bash
cd app
npm ci
npm run lint
npx tsc --noEmit
npm test -- --reporter=dot
npm run build
npm run dev
```

Health checks:

```bash
curl -i http://localhost:8000/
curl http://localhost:8000/health
```

Then verify manually: open the store -> AI Mode -> send a request -> confirm the online answer or offline label -> stop a request -> edit/clear memory -> add and compare a product -> open product details and use Ask AI -> build a bundle and confirm the quote shows 0% applied discount and seller-rule validation -> confirm repeated Add clicks do not exceed current stock.

## Explicit NOT DONE

- Real checkout, payment, order creation, or seller-side order visibility.
- Durable session memory and account-backed cross-device conversations.
- Live provider verification and scored live-model evals.
- Compare share URL from chat.
- Full browser E2E test.
- R2-B2 seller dashboard, analytics, AI Hub, recommendation queue, simulator, forecast, and quality polish.
