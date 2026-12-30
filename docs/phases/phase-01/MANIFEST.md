# Phase 01 manifest (base: 3b52805)

## Added
- ai-service/app/compat.py, ai-service/app/skills.py, ai-service/app/data/store_rules.json
- ai-service/tests/test_parity.py, test_skills.py, fixtures/fit_parity.json
- app/src/core/price-history.ts
- app/src/app/api/price-history/route.ts
- app/src/design/rezalee/data/phase01.test.ts, python-parity.test.ts
- docs/phases/phase-01/

## Modified
- README.md
- ai-service/app/agent.py, tools.py, pyproject.toml, tests/test_tools_and_agent.py
- app/src/design/rezalee/RezaleeApp.tsx
- app/src/design/rezalee/components/store/AIChat.tsx, ShoppingTools.tsx
- app/src/design/rezalee/data/ai-skills.ts

## Deleted
None.

## Compatibility
- No new packages and no database migration.
- After changing compatibility rules, slots or pairing partners in TypeScript, run
  `UPDATE_PARITY=1 npm test` in `app/` (PowerShell: `$env:UPDATE_PARITY=1; npm test; Remove-Item Env:UPDATE_PARITY`)
  and then change `ai-service/app/compat.py` to match.

## Next phase
02 Seller intelligence: promotions that reach the quote after approval, inventory and sales analysis,
an action list with approve or reject.
