# Rezalee R2-B2A Report — Seller-rule fixes + demo commerce loop

## Source baseline and scope

- Repository: `rezalee71017/commercial-operations-ai`
- Branch: `feat/ai-integration`
- User-reported baseline commit: `774be1d` (TypeScript 0 errors, ESLint 0 errors, 153 web tests passed, build passed).
- Runtime source assumption: the latest locally available R2-B1 tree at `/mnt/data/rezlee-r2-work`, which contains the generated R2-B1 artifact and the reconstructed `Workspace.tsx` synchronization correction. The newly mentioned `rezlee-r2-base.zip` was not present in the runtime. No user-local, unprovided edits can be detected; compare before applying if you have changed any listed file locally.
- No database schema or migration files were changed.

## Implementation status

| Item | Status | Notes |
|---|---|---|
| Seller-rule bundle discount engine | IMPLEMENTED-UNTESTED | Reads optional seller-authored tiers from the existing JSONB `policies.rules` value. The B2A API accepts tiers, but this batch does not add the seller tier editor; that UI is delivered in B2B. Tier matching uses distinct product count and category mix; the result is capped by `maxDiscountPct` and rejected if it breaches `minMarginPct`. No default discount tiers were invented; if none are configured, no discount is offered. |
| Customer-visible read-only discount result | IMPLEMENTED-UNTESTED | Quote returns applied percentage, tier ID, and reason. Browser input cannot provide discount, price, cost, or stock. |
| Preserve seller tiers when legacy Rules UI saves global limits | IMPLEMENTED-UNTESTED | `saveRules` merges old optional tiers when a caller sends only min margin and max discount. |
| Agent context in system prompt | IMPLEMENTED-UNTESTED | Context text is no longer an assistant-first message. Leading assistant-only history entries are removed before the current user turn. Regression test added. |
| Session TTL and capacity | IMPLEMENTED-UNTESTED | 30-minute idle TTL and 1,000-session cap by default; least-recently-used eviction. Unit tests added. |
| `asyncio_mode` and fixture loop scope | IMPLEMENTED+TESTED (configuration inspection) | `ai-service/pyproject.toml` already explicitly sets `asyncio_mode = "auto"` and `asyncio_default_fixture_loop_scope = "function"`; no change was necessary. |
| Windows hosted test portability | IMPLEMENTED+TESTED (source inspection) | `hosted.test.ts` already skips the socket-server suite on Windows. No source change was necessary. |
| Manual Gemini/OpenRouter smoke script | IMPLEMENTED-UNTESTED | `ai-service/scripts/smoke_live.py` runs each configured provider through the router/agent, prints model, latency and tool trace, and never prints credentials. Not run because it requires the user's provider keys and a running web catalog. |
| 12-scenario eval runner | IMPLEMENTED-UNTESTED | Stub provider is default; `--live` selects configured providers. Scores deterministic ID, budget, stock, discount-tool, comparison and clarification checks. Eval runner tests added. |
| Demo checkout API | IMPLEMENTED-UNTESTED | `POST /api/orders` requires an idempotency key, re-quotes from DB catalog and rules, atomically decrements stock, inserts order/items and audit entry. No payment is collected. |
| Checkout idempotency and stock regression tests | IMPLEMENTED-UNTESTED | DB tests cover order creation, replay, key conflict, stock rejection and seller query visibility. Tests were added but not executed in this runtime. |
| Seller Orders page | IMPLEMENTED-UNTESTED | Existing `/orders` page now displays product names, subtotal, seller discount, total and demo checkout source. |
| Share comparison link from AI Mode | IMPLEMENTED-UNTESTED | AI Context panel copies a `?compare=` link; loading the link restores valid same-kind comparison IDs. |
| Full browser E2E chat → bundle → cart → checkout → seller order | PLANNED | DB-level checkout-to-seller-query regression exists, but no browser E2E runner is available/configured in this batch. |

## Root-cause and safety notes

- The prior cart-add path had a stale asynchronous cart snapshot; R2-B1 already introduced a latest-cart ref and duplicate-operation gate. This batch adds the missing server-side checkout transaction and idempotency key. A repeated checkout with the same key and same request replays the original order; reusing the key for a different request conflicts.
- Checkout trusts only product IDs, quantities, purpose and optional integer-cent budget. Prices, stock, costs and seller rules are re-read server-side.
- The order is explicitly `demo_confirmed`, source `demo-customer-checkout`; no payment provider or payment collection is connected.
- Seller bundle tiers are optional and stored inside the existing JSONB rules value. No migration is required. There is no implicit default discount schedule.
- `hosted.test.ts` and `pyproject.toml` already met the Windows skip and pytest-asyncio configuration requirements in the source baseline, so they were intentionally not modified.

## Verification — actual output

### Passed

```text
$ python -m compileall -q app scripts tests
Python compileall: PASS
```

```text
$ TypeScript transpile syntax check (all app/src .ts and .tsx files)
TypeScript syntax parse: 199/199 files passed
```

### Not passed / not verifiable in this runtime

```text
$ npm run lint
> commercial-operations-ai@2.0.0 lint
> eslint .
sh: 1: eslint: not found
exit 127
```

```text
$ npx --no-install tsc --noEmit --pretty false
TypeScript exited 1. Representative errors:
- Cannot find module 'drizzle-kit' or its corresponding type declarations.
- Cannot find module 'next' or its corresponding type declarations.
- Cannot find name 'process' (missing @types/node).
- Cannot find module 'vitest' or its corresponding type declarations.
This is not a valid full project typecheck because runtime dependencies are absent.
```

```text
$ npm test -- --reporter=dot
> commercial-operations-ai@2.0.0 test
> vitest run --reporter=dot
sh: 1: vitest: not found
exit 127
```

```text
$ npm run build
> commercial-operations-ai@2.0.0 build
> next build
sh: 1: next: not found
exit 127
```

```text
$ python -m pytest -q
Collection failed with ModuleNotFoundError: No module named 'langgraph'
exit 2
```

The new DB and Python tests were not executed successfully. No live Gemini/OpenRouter request was made. No claim is made that the new API/DB flows are runtime-tested.

## Apply on Windows PowerShell

Run this from the repository root after placing the ZIP in Downloads. The preflight stops if your working tree has uncommitted local changes:

```powershell
$RepoRoot = (Resolve-Path .).Path
$PatchZip = (Resolve-Path "$env:USERPROFILE\Downloads\rezlee-r2-b2a-fixes-commerce-v1.zip").Path
$Dirty = @(git -C $RepoRoot status --porcelain)
if ($Dirty.Count -gt 0) { throw "Working tree has local changes. Commit/stash and review conflicts before applying." }
$Stage = Join-Path $env:TEMP "rezlee-r2-b2a-stage"
if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
Expand-Archive -LiteralPath $PatchZip -DestinationPath $Stage
Copy-Item -Path (Join-Path $Stage "*") -Destination $RepoRoot -Recurse -Force
```

Review the diff before committing:

```powershell
git status --short
git diff --check
git diff -- app/src/core/customer-quote.ts app/src/db/customer-orders.ts app/src/app/api/orders/route.ts
```

## Verify on the real repo

```powershell
cd ai-service
pip install -e ".[dev]"
python -m pytest -q
python -m compileall -q app scripts tests
```

Start the web app in a second terminal so the eval runner can read the catalog:

```powershell
cd app
npm ci
npm run lint
npx tsc --noEmit
npm test -- --reporter=dot
npm run build
npm run dev
```

Then from `ai-service`:

```powershell
python scripts\eval_runner.py
# Manual live provider check after setting GEMINI_API_KEY and OPENROUTER_API_KEY:
python scripts\smoke_live.py
```

Manual commerce check: add two products to cart → Place demo order → confirm the cart clears only on success → open `/orders` in the merchant workspace and verify item names, subtotal, seller discount and total. Repeat the same HTTP checkout with the same `Idempotency-Key` to verify replay does not decrement stock twice.

## Next

R2-B2B continues from this state: seller AI Hub and polish. It must not replace or reimplement the checkout/order flow above.
