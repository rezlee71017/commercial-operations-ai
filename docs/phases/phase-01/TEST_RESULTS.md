# Phase 01 test results

Run on Linux, Node 22.

| Command | Result |
|---|---|
| `npm test` | 73 files, 445 tests passed (Phase 00: 436) |
| `npm run typecheck` | passed |
| `npm run lint` | passed |
| `npm run build` | passed |
| `python -m pytest -q` | 153 passed (Phase 00: 145) |

Browser (headless Chrome, production build, no model key, AI service not running): the price history card on
a product page, and the upgrade and price history requests in AI Mode, behaved as expected. The console showed
only 503 responses, from the AI service not being available.

The price history, pairing and list tools were also called from Python against the running web app.

Not run: Windows, a phone-size screen, a live language model choosing the new tools, a real deployment.
