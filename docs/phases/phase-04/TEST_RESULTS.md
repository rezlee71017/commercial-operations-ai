# Test results (cloud Linux sandbox, Node 22, 2027-01-01; base commit d71ef54)
- npm test: 82 files, 474 tests passed
- tsc --noEmit: passed
- eslint: passed
- next build: passed
- ai-service pytest: 153 passed (Python code unchanged)

Browser pass (Chromium, dev server, local database, no AI service):
- 15 seller views open at 1366px without horizontal overflow or page errors
- agent question -> promotion proposal -> approve -> live; shop shows the ribbon
- agent bundle -> approval -> confirm -> run status "executed"
- segment campaign -> propose -> approve
- mobile 390px: overview, agent, customers, data quality without overflow
- Expected: /api/operator/intelligence returns 503 on Analytics while the AI service is not running.

Not tested: a real language model, Windows, every old button on every view, tablet width, dark theme.
