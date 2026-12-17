# R5 changes

## Task definitions and assumptions

The supplied B1 archive marks P0-d/e/f and P1-P5 as not started, but does not include their original ticket titles or acceptance criteria. The following are explicit working interpretations derived from the existing code, the P0-0 follow-up notes, and the Proposal -> Approval -> Execution boundary. They are implementation assumptions, not claims about the missing original tickets.

| Phase | Understood scope | Acceptance criteria used | Assumptions |
|---|---|---|---|
| P0-d | Remove cross-request mutable agent state, especially the shared shopping budget. | Concurrent runs carry their own budget through graph state; no request can change another request's tool budget. | The `_budget` instance field was an unintended race because a `ShoppingAgent` can serve multiple requests. |
| P0-e | Enforce customer-rejected product exclusions at the server/tool boundary, not only in prompt text. | Rejected IDs are removed from tool product results, direct lookups, product ID lists and winner IDs before the model sees them. | Browser IDs remain hints; catalog records are resolved server-side where names are needed. |
| P0-f | Make already-shown exclusions apply only to refinement requests, while preserving comparison behavior. | Refinement requests exclude shown products; comparison scenarios can still inspect selected products; final recommendation IDs follow the same exclusions. | Refinement language follows the existing TypeScript adapter vocabulary (`cheaper`, `better`, `another`, `different`, `alternative`, etc.). |
| P1 | Strengthen structured context resolution and provenance. | Context is serialized as JSON data; referenced/excluded IDs are resolved against the current catalog; no browser-supplied price/stock facts are trusted. | The existing Pydantic/TypeScript field names and limits are the contract and must not be changed casually. |
| P2 | Bound agent tool execution and preserve graceful failure behavior. | Each model turn can execute at most 4 tools and one run at most 16; each tool remains timeout-bounded; failures become safe tool results. | Existing `tool_timeout_s` remains the per-call timeout; no new execution or approval capability is added to the read-only agent. |
| P3 | Keep recommendation IDs and tool traces consistent with policy-filtered results. | Filtered products do not reappear in trace product IDs or the final recommended ID list; metadata is retained where safe. | Tool traces are operational provenance, not a second recommendation channel. |
| P4 | Add focused automated regression tests for the new context policy. | Tests cover refinement detection, comparison exception, rejected/shown filtering, direct lookup blocking and comparison winner cleanup. | Python tests are the available test surface in this archive; full app tests require the omitted application workspace. |
| P5 | Document assumptions, implementation status and verification limitations. | This section and the checklist below distinguish tested behavior from compile-only or unrun checks. | The ZIP is a source patch, not a complete repository checkout; files not present in the archive cannot be used to claim full-project verification. |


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


## R5 round 3 implementation checklist

| Phase / task | Status | Files |
|---|---|---|
| P0-d — per-request budget isolation | Partial — implemented in graph state; agent integration/concurrency test not runnable from this archive | `ai-service/app/agent.py` |
| P0-e — deterministic rejected-product enforcement | Partial — policy unit-tested; live LangGraph/tool integration not runnable because runtime dependencies and tool modules are absent | `ai-service/app/context_policy.py`, `ai-service/app/agent.py`, `ai-service/tests/test_context_policy.py` |
| P0-f — refinement-only shown-product exclusion and comparison exception | Implemented+tested at policy-helper level; full agent integration not run | `ai-service/app/context_policy.py`, `ai-service/app/agent.py`, `ai-service/tests/test_context_policy.py` |
| P1 — structured context/catalog provenance | Partial — JSON serialization and server-side catalog resolution implemented; full request integration not run | `ai-service/app/agent.py`, `ai-service/app/schemas.py` (existing contract preserved) |
| P2 — bounded tool execution and graceful failure | Partial — per-turn/per-run limits added; Python compile checked; LangGraph runtime tests not run | `ai-service/app/agent.py` |
| P3 — filtered recommendation IDs and trace consistency | Partial — tool results are filtered before trace/recommendation extraction; full agent integration not run | `ai-service/app/agent.py`, `ai-service/app/context_policy.py` |
| P4 — policy regression tests | Implemented+tested — 6 new policy tests plus 2 existing context-state tests passed | `ai-service/tests/test_context_policy.py`, `ai-service/tests/test_context_state.py` |
| P5 — assumptions, status and verification record | Implemented+checked — documentation updated | `docs/R5_CHANGES.md` |

## Round 3 verification

- **Passed:** `python -m compileall -q app tests` (Python syntax compilation).
- **Passed:** `python -m pytest -q` from `ai-service/` — 7 tests passed.
- **Not run:** `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`. The supplied ZIP does not contain `package.json`, lockfiles, Next.js app routes, the full `app/src` dependency tree, or `node_modules`; the imported frontend modules are absent from this patch archive.
- **Not run:** end-to-end LangGraph agent tests. `langgraph` is not installed in the execution environment, and the archive omits `app/errors.py`, `app/providers/`, and `app/tools/` required to instantiate the agent.
- **Preserved:** `ai-service/app/schemas.py`, `app/src/api/generated/ai-service.ts`, and the existing TypeScript assistant contracts were not changed. The Proposal -> Approval -> Execution boundary remains intact; the Python shopping agent remains read-only.
