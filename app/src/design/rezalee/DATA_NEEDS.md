# Rezalee data needs

## Contract status

No fields were added to or removed from `types.ts` in this pass. Existing `ChatResponse` and `Block` contracts were preserved, including `shopping_project` and `error`.

## Current implementation boundaries

The UI reads products through `data/api.ts`, which calls the same-origin `/api/products` endpoint and falls back to local synthetic catalog records when the endpoint is unavailable. Bundle quotes use `/api/customer/bundle-quote`; customer chat uses `/api/assistant` with deterministic catalog fallback; seller copilot uses the streaming `/api/run` workflow. UI components should keep using these adapters rather than importing `data/demo.ts` directly.

## Backend data required for a real integration

| Resource | Required fields / behavior | Current status |
|---|---|---|
| Product catalog | Stable product ID, name, brand, category, kind, price in integer minor units, currency, availability/stock, image URL, specs, strengths, limitations, compatibility and complementary relations | Synthetic demo records |
| Product detail | Fetch one product by stable ID; distinguish not-found, unavailable, and transport errors | Resolved through catalog adapter; endpoint/fallback status is exposed to the UI |
| Product search | Query, filters, pagination, deterministic sort, and empty/error response | Local in-memory filter only |
| Inventory | Authoritative quantity, reservation rules, updated timestamp, and stock conflict response | Synthetic stock values; no reservation |
| Bundle quote | Server-authoritative line prices, discount allocation, subtotal, total, currency, quote expiry/version, missing products, and stock validation | `/api/customer/bundle-quote` performs the current quote validation; quote expiry/version remains a future contract need |
| Cart | Persistent cart/session ID, line ID, product ID, quantity, authoritative unit price, currency, and validation result | Cart lines persist in browser storage; bundle additions are server-quoted; checkout creates a simulated order record only |
| Comparison | Catalog fields plus an authoritative comparison summary if the backend provides one | Local catalog comparison |
| AI chat | Session ID, request context, typed response blocks, provider/model metadata, trace ID, error code, and retryability | `/api/assistant` when configured, with deterministic catalog fallback; provider metadata and trace contracts remain incomplete |
| Shopping project | Project ID, title, owner/session, product IDs, optional budget/currency, timestamps, and persistence operations | Product selections persist in browser storage and are scoped per conversation; no server project endpoint |
| Merchant identity | User ID, tenant/store ID, roles, permissions, and authentication/session lifecycle | Demo gate only |
| Operations run | Run ID, request, status, proposal, policy checks, event log, actor, timestamps, idempotency key | Seller requests stream through `/api/run`; approval history is read from the operator AI Hub API. The overview activity list is current-session only |
| Policy evaluation | Versioned rules, authoritative cost/price inputs, margin and discount checks, reason codes | Local preview plus server-side workflow/quote validation; rules version and audit provenance need a durable contract |
| Ratings/reviews | Verified source, rating scale, count, review provenance, moderation state, and freshness timestamp | Not implemented; no values should be inferred |

## Recommended API behavior

- All network-backed reads and writes should be asynchronous and return typed success/error states.
- Quote and checkout-related prices, discounts, inventory, and policy decisions must be computed/validated by the trusted backend, not trusted from browser state.
- Include currency explicitly with all monetary amounts; current demo contract uses integer cents and USD formatting.
- Product and bundle responses should include stable IDs and an updated/version timestamp so stale cart or proposal data can be detected.
- AI responses must validate against the existing `Block` union before rendering. Unknown block types should produce a safe error/fallback rather than being silently treated as trusted data.
- Sensitive merchant actions require server-side authorization, idempotency, audit events, and explicit approval policy.

## Fields not added in this pass

No backend-shared type fields are proposed as mandatory changes yet. The current baseline does not specify a complete backend API schema, currency model beyond the current USD formatter, quote lifecycle, authentication provider, or cross-device persistence contract. Those decisions should be agreed with the backend owner before changing `types.ts`.

## Pack B+C+D additions
- Demand events: no persisted demand/search/chat intent event table is currently guaranteed by the UI contract. Until a server-owned endpoint and table exist, unmet-demand analytics must show an explicit unavailable state and must not infer counts from browser events.
- Historical order time series: forecasts and revenue/margin trends require timestamped order-line data from the database. Existing synthetic order fixtures are not a substitute for connected history.
- Seller identity/auth: the current merchant entry is demo access, not production authentication. A production deployment must enforce merchant sign-in and operator authorization server-side.
- Product image provenance: new image downloads require `PEXELS_API_KEY` or `PIXABAY_API_KEY` in the local environment. This implementation only updates tooling and contact-sheet review; no images were downloaded as part of this delivery.

- Approved bundle storefront feed: the current repository does not expose a customer-readable endpoint that lists seller-approved bundle records. The chat can request a quote through `/api/customer/bundle-quote`, but displaying approved seller bundles in the storefront needs an existing or newly authorized read endpoint. No local static list is presented as approved data.
- Seller bulk editing: the current product contract supports individual price and stock edits; no safe bulk-update API is available. The Products & Stock page therefore exposes individual edits only.
- Product-level rejection memory is stored per conversation in the browser and included in chat history; it is not yet a server-persisted preference record.
- Buyer memory controls: budget, preferred brands/categories, viewed items, saved setup items and exclusions persist per conversation in browser storage. A user-controlled memory on/off setting and cross-device/server persistence are not available in the current API contract.
- Reset sample data: no authenticated, safe reset endpoint exists for catalog, order history, runs and audit records. A client-side button must not call local database reset scripts or delete server data.
- Analytics drill-down and export: current AI Hub endpoints provide aggregate charts and tables, but no stable drill-down query contract or CSV export endpoint is available.
- Proposal funnel: no persisted lifecycle event contract currently distinguishes generated, edited, submitted, approved, rejected, executed and failed proposals across the full funnel. Do not infer a funnel from current queue counts.
