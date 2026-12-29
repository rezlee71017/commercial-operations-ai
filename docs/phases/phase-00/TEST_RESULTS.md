# Phase 00 test results

Run on Linux, Node 22.24, Python 3.13, scikit-learn 1.10.

| Command | Result |
|---|---|
| `npm test` | 71 files, 436 tests passed (baseline 417) |
| `npm run typecheck` | passed |
| `npm run lint` | passed |
| `npm run build` | passed (failed before this phase here: Google Fonts unreachable) |
| `python -m pytest -q` | 145 passed, no warnings (baseline 139, 1 warning) |
| `python intent/train.py` | held-out 23/28; the trained browser model file is left unchanged |
| `python scripts/eval_nlu.py` | 96% on 26 sentences |

Browser (headless Chrome, production build, no model key): `/`, `/shop`, `/bundles`, `/studio`, `/account`, `/ai`
loaded with no console errors and no external requests; four chat requests behaved as expected.

Not run: Windows, a phone-size screen, a live language model, the Docker images, a real deployment.
The DEP0190 fix is for the Windows path and could not be observed on Linux.
