# R5 changes

## P0-0 Baseline repair (implemented + tested)
- Follow-ups: substring kind match let "headphones" select "Phones"; now whole-word match (`chatAdapter.ts`).
- `api.test.ts`: the test was wrong. Seeded stock must not become an availability claim.
- `events.ts`: feature-detect `window.dispatchEvent`.
- React Compiler lint: derive state during render, `useSyncExternalStore` for color scheme, keyed request/page state, state instead of a ref read during render. No eslint-disable.
- A few effect-driven updates are deferred with `queueMicrotask` (shared cart, compare link, route sync, seller orders loading). Candidates for a cleaner refactor in P0-d.
- `next/image` (unoptimized) replaces `<img>` in `UI.tsx`.
- Type errors in `AIHubPanel.tsx` and `events-analytics.test.ts`.

## B1 — P0 a, b, c (implemented; partial remote-context handoff)

### Implemented
- AI conversation exclusions and previously shown products now travel as structured `rejectedProductIds` / `shownProductIds` context. Hiding/unhiding a product and clearing context no longer insert synthetic user messages or expose internal product IDs in the transcript.
- Deterministic recommendations and remote recommendation cards filter rejected and already-shown IDs. The `/api/assistant` request validator accepts and bounds these fields plus a validated `scenario`.
- Compare modes use a shared deterministic spec-row selector: all-specs shows the recorded comparison set; differences-only filters to varying values. Cross-category comparisons remain restricted to specifications present for every selected product.
- Compare Add to bag keeps the modal open, requests the current server quote, suppresses the cart drawer for that action, updates the shared bag count, and shows an inline success/failure message.
- Ask AI from the storefront comparison closes the comparison and opens `/ai` with `comparedIds` and `scenario: "comparison"` in structured context. Ask AI from the AI Mode comparison continues the active conversation with the same structured context.
- Category rail renders only in Shop/Explore and is hidden while Account is open. The Shop mega-menu closes on item navigation, outside pointer interaction, Escape, and route synchronization.

### Verification
- **Implemented + runtime checked:** compare-row selection (same-category and cross-category), server context validation (valid/invalid scenarios), deterministic shown/rejected product filtering.
- **Implemented + syntax checked:** all 248 app TypeScript/TSX files parsed with 0 syntax diagnostics.
- **Not run:** Vitest, ESLint, full project type-check, Next build, browser interaction checks. Dependency installation did not complete in the available execution window; `node_modules` is absent. A global `tsc --noEmit` attempt exited 2 because project dependencies and type declarations (Next, React, Vitest, Node types, Drizzle Kit) are unavailable in this sandbox.
- **P0-0 baseline:** preserved; no eslint-disable directives added. Its prior verified results remain as documented above, but were not rerun in this batch.
- **Backend boundary:** comparison IDs reach the existing Python-service bridge as `compared_ids`. The new `scenario`, rejected IDs and shown IDs are accepted and preserved at the web API boundary. Rejected/shown IDs are enforced by the web adapter; forwarding these additional fields into the Python NLU schema is deferred to P3 to avoid changing the service contract in B1.

## Not started
P0-d/e/f, P1-P5.

## B1 review fixes

- Fixed: the browser could send 24 shown IDs while the server accepts 20 (request rejected, silent offline fallback).
- Fixed: already-shown products were removed from every remote answer; now only for "cheaper / another / different" requests.
- Fixed: without the AI service, "Ask AI" from Compare ignored the selected products.
- The bridge and the Python service now accept rejected IDs, shown IDs and scenario.
- AI Mode add-to-cart shows a confirmation with "View bag" instead of opening a hidden drawer.
- Fixed a type error in compare.test.ts.
- Not tested: interactive browser check, live LLM call.
