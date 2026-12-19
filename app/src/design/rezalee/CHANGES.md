# Rezalee baseline changes

## Scope and source mapping

The uploaded archive was treated as the only source of truth. Archive paths are intended to map as follows:

- `rezalee/**` → `app/src/design/rezalee/**`
- `brand/**` → `app/public/brand/**`

No Figma project, remote repository, backend, or external service was accessed or modified.

## Implemented in this source

1. **AI Mode layout and response rendering**
   - Reworked the AI view into a conversation workspace with a desktop-side shopping-project panel and responsive single-column behavior on smaller screens.
   - Added render paths for the existing `shopping_project` and `error` `ChatResponse` block types. Existing `text`, `product_cards`, `comparison_table`, `clarifying_question`, and `no_match` handling remains.
   - Kept the catalog-driven deterministic adapter. Product reasons and displayed product fields still come from catalog data.

2. **Bundle and comparison safety**
   - Replaced the bundle editor's non-null product assertion with explicit missing-product handling.
   - Moved bundle quote totals and discounted unit prices into the async `data/api.ts` boundary. Bundle and operations UI now display the returned quote.
   - Added guards for an empty/undersized comparison list and for stale product IDs in compare selection.
   - Moved the comparison lowest-price/delta summary into the async data boundary.
   - Added a stale-cart-line fallback instead of asserting that every cart product still exists.

3. **Async catalog state**
   - Added loading, empty-result/error, and retry behavior to the top-level catalog load.
   - Existing filtered-catalog empty state remains in the storefront.
   - Catalog, quote, cart-total, and comparison-summary access is routed through async API functions.

4. **Data import boundary**
   - UI components no longer import `data/demo.ts` directly. UI-facing constants/helpers are re-exported through `data/api.ts`.
   - `data/demo.ts` remains a synthetic local data provider behind that boundary; `data/chatAdapter.ts` also continues to consume it as a data-layer implementation.

5. **Visual system and brand**
   - Replaced the bundle section's lavender/purple surface with the cream/green/orange Rezalee palette.
   - Updated remaining purple accents found in the storefront and operations views to brand green/orange tones.
   - Refined `brand/rezalee.svg` with cream script lettering, a curved orange arrow, and a deep-green background.

6. **Lottie-ready placeholders**
   - Added a reusable labelled `LottieSlot` component and visible slots for catalog loading, empty shopping bag, and add-to-cart confirmation.
   - No Lottie runtime, animation asset, or npm package was added. These are placeholders only.

## Bug/fix log

| Area | Problem in baseline | Change |
|---|---|---|
| Catalog startup | A rejected catalog request could leave the app in an indefinite loading view | Added loading/ready/error state and retry action |
| Cart | A stale product ID was cast to `MerchantProduct`, then dereferenced | Added a safe fallback row |
| Bundle editor | Missing products were force-unwrapped; totals were calculated in the component | Missing IDs are reported; quote comes from async API layer |
| Bundle theme | Lavender background and purple text/badges diverged from brand | Replaced with green/cream/orange palette |
| Storefront compare selection | A stale product ID was force-unwrapped | Added a missing-product guard |
| Compare modal | Empty product arrays could lead to `Math.min(...[])` / invalid comparison content | Added minimum-item guard; summary is async and null-safe |
| Operations proposal | Product IDs were force-unwrapped and customer price was computed in the component | Added missing-item state and async quote display |
| AI response adapter UI | `shopping_project` and `error` response blocks were not rendered | Added explicit render paths without changing the shared block union |
| UI/data coupling | Components imported synthetic demo records directly | Routed UI imports through `data/api.ts` |

## Implemented vs. mock

### Implemented locally in the provided source

- Responsive AI conversation layout and shopping-project panel.
- Rendering for all declared chat block types handled by the component.
- Local catalog loading/error states, retry, comparison guards, missing-item handling, and quote presentation.
- Async function boundaries for local catalog, bundle quote, cart total, and comparison summary.
- Theme, logo, and labelled animation placeholder UI.

### Still mock / not production-connected

- Product catalog, prices, stock, cost, compatibility graph, bundle templates, orders, and workflow history are synthetic records from `data/demo.ts`.
- AI matching is deterministic local matching unless `NEXT_PUBLIC_AI_ENDPOINT` is configured. No real AI provider was verified in this task.
- Merchant sign-in remains demo access, not authentication.
- Cart and merchant edits are in-memory session state; no persistent cart/order or database write is connected.
- Approval/publishing is local UI state only; it does not trigger external execution, inventory reservation, or fulfillment.
- Product imagery remains representative/demo imagery, not verified SKU photography.
- Lottie placeholders are static labelled boxes; no animation plays.
- No verified ratings/reviews are added or fabricated.

## Verification status

- **Not tested:** full application build, browser rendering, interaction/E2E flow, unit-test suite, and backend integration.
- A TypeScript check was attempted against the extracted source. It could not complete because this baseline archive does not include project dependencies or package manifests; React and `react/jsx-runtime` typings/modules were unavailable, and the pre-existing chat adapter's Node `process` typing was also unavailable. JSX-related diagnostics that depend on React typings therefore remain unverified.
- No dependency was installed and no package manifest was changed.
