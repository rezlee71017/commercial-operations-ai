# R5 changes

## P0-0 Baseline repair (implemented + tested)
- Follow-ups: substring kind match let "headphones" select "Phones"; now whole-word match (`chatAdapter.ts`).
- `api.test.ts`: the test was wrong. Seeded stock must not become an availability claim.
- `events.ts`: feature-detect `window.dispatchEvent`.
- React Compiler lint: derive state during render, `useSyncExternalStore` for color scheme, keyed request/page state, state instead of a ref read during render. No eslint-disable.
- A few effect-driven updates are deferred with `queueMicrotask` (shared cart, compare link, route sync, seller orders loading). Candidates for a cleaner refactor in P0-d.
- `next/image` (unoptimized) replaces `<img>` in `UI.tsx`.
- Type errors in `AIHubPanel.tsx` and `events-analytics.test.ts`.

## Not started
P0 a-f, P1-P5.
