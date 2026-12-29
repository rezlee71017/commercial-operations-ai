# Phase 00 manifest (base: 2ba6d4e)

## Added
- ai-service/tests/test_budget_parsing.py
- app/src/app/api/health/route.ts
- app/src/design/rezalee/data/phase00.test.ts
- docs/phases/phase-00/AUDIT.md
- docs/phases/phase-00/CHANGELOG.md
- docs/phases/phase-00/MANIFEST.md
- docs/phases/phase-00/TEST_RESULTS.md

## Modified
- .gitignore
- ai-service/app/nlu/model.py
- ai-service/app/tools.py
- ai-service/intent/train.py
- ai-service/pyproject.toml
- app/package-lock.json
- app/package.json
- app/src/app/(figma)/layout.tsx
- app/src/app/(legacy)/layout.tsx
- app/src/design/rezalee/components/shared/UI.tsx
- app/src/design/rezalee/data/ai-skills.ts
- app/src/design/rezalee/data/chatAdapter.ts
- app/src/design/rezalee/data/understand.ts
- app/src/design/rezalee/rezalee.css
- app/src/lib/fonts.ts
- render.yaml
- scripts/dev-all.mjs

## Deleted (the ZIP cannot delete; see commands)
- app/src/proxy.ts

## Why
- `app/src/design/rezalee/data/*`: budget, category, save and pairing fixes, with tests
- `ai-service/*`: money parsing, scikit-learn parameter, duplicate tool fields
- `app/package*.json`, `fonts.ts`, `rezalee.css`: self-hosted fonts
- `scripts/dev-all.mjs`, layouts, `UI.tsx`, `.gitignore`: warnings and housekeeping
- `app/src/app/api/health/`, `render.yaml`: health check

## Compatibility
- Run `npm run install:app` after extracting (three new font packages).
- Python now needs scikit-learn 1.10 or newer.
- No database migration.
