# Rules for anyone (human or AI) working on this repo

Status of features lives in README.md. Do not claim a feature works unless it is implemented AND tested.

## Stack and commands
- Web app: Next.js + TypeScript in `app/`.
- Tests: `cd app && npm test` (Vitest). Run them before saying a task is done.
- Core logic: `app/src/core/`. Database and execution: `app/src/db/`. Demo data: `app/src/data/`.
- Python AI service: `ai-service/` (FastAPI, Pydantic, LangGraph). Tests: `cd ai-service && python -m pytest`.
- UI: `app/src/design/rezalee/` is the canonical source of truth for the Rezalee interface. Direct visual redesign and implementation in code are authorized; Figma is a visual reference only. Keep API clients, database logic, AI providers and business rules in their existing non-design layers.

## Non-negotiable rules
1. Prices, stock levels, margins and totals come from the catalog or deterministic code, never from the LLM.
2. The policy engine (`core/policy.ts`) is the only thing that decides whether a proposal is allowed.
3. Validate all LLM output (zod) before using it. Model failures must show as visible failures.
4. Progress shown in the UI must come from real recorded events. Never fake steps.
5. Every demo record is marked `isSynthetic: true`. Do not present synthetic results as real-world evidence.
6. Never commit secrets (.env, API keys). Use `app/.env.local` and keep `.env.example` updated.
7. Money is stored and calculated as integer cents. Floats are only for display.
8. Stock and orders change ONLY through `decideRun` (`app/src/db/execute.ts`): one transaction that re-checks the rules first.
9. Customer-facing data never contains purchase cost or margin. Use `toPublicProduct` (`core/public.ts`). Cost and margin are operator-only.
10. The code in `app/src/design/rezalee/` is the canonical source of truth for the UI. Figma is a visual reference only; direct UI implementation and redesign in code are authorized. Preserve existing behavior and design-system consistency.
11. Database schema changes go through Drizzle migrations (`npm run db:generate`), never by editing tables by hand in the Supabase dashboard.
12. `POST /api/runs/[id]/decision` must require a signed-in merchant before any public deployment.

13. LLM providers are configured by environment keys with failover (Gemini, OpenRouter, and optionally Groq, Cerebras, Mistral). Provider code stays separate from business logic, keys stay server-side, and every provider call has a timeout and bounded retries (`docs/decisions/0006-python-ai-service-and-providers.md`).
14. The Python agent is advisory and read-only. It never changes prices, stock, rules or approvals; those go through the TypeScript policy engine and `decideRun`.

## Working style
- One task = one GitHub Issue = one branch. Keep diffs small; do not touch unrelated files.
- New business rule => new unit test, including a boundary case.
- Prefer the simplest solution; add a dependency only when it clearly pays for itself.
- Big decisions get a short note in `docs/decisions/`.
- Edit files directly on a branch. Do not commit `.patch`/`.diff` files, backups, logs or generated reports.
