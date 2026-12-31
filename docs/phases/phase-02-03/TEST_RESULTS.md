# Test results (Linux sandbox, 2026-12-31)

| Check | Result |
|---|---|
| `npm test` | 76 files, 454 tests passed |
| `npm run typecheck` / `npm run lint` | clean |
| `npm run build` | compiled |
| `pytest` (ai-service) | 153 passed |
| `EVAL_SYSTEM=baseline npm run eval:agent` | 7 passed, 5 failed; 6 of 11 proposals break a store rule |
| `LLM_MODE=mock npm run eval:agent` | 6 passed, 6 failed (scripted double, only tests the harness) |
| Browser (Chromium, dev server) | approve an action; create and approve a promotion; `/api/offers` returns it |

Not run: live model evaluation, Windows, hosted database. The Analytics page returns 503 for the Python insights panel when the Python service is not running.
