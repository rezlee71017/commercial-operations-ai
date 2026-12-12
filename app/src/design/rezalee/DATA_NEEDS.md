# Rezalee data needs

## Contract status

No fields were added to or removed from `types.ts` in this pass. Existing `ChatResponse` and `Block` contracts were preserved, including `shopping_project` and `error`.

## Current demo implementation

The async functions in `data/api.ts` currently wrap local synthetic records from `data/demo.ts`. They provide a replaceable boundary, not a live backend. UI components should continue to import catalog/business data through `data/api.ts` and chat operations through `data/chatAdapter.ts`; components must not import `data/demo.ts` directly.

## Backend data required for a real integration

| Resource | Required fields / behavior | Current status |
|---|---|---|
| Product catalog | Stable product ID, name, brand, category, kind, price in integer minor units, currency, availability/stock, image URL, specs, strengths, limitations, compatibility and complementary relations | Synthetic demo records |
| Product detail | Fetch one product by stable ID; distinguish not-found, unavailable, and transport errors | `getProduct` reads local demo data asynchronously; no network backend |
| Product search | Query, filters, pagination, deterministic sort, and empty/error response | Local in-memory filter only |
| Inventory | Authoritative quantity, reservation rules, updated timestamp, and stock conflict response | Synthetic stock values; no reservation |
| Bundle quote | Server-authoritative line prices, discount allocation, subtotal, total, currency, quote expiry/version, missing products, and stock validation | Async local quote helper; not server-authoritative |
| Cart | Persistent cart/session ID, line ID, product ID, quantity, authoritative unit price, currency, and validation result | In-memory state |
| Comparison | Catalog fields plus an authoritative comparison summary if the backend provides one | Local catalog comparison |
| AI chat | Session ID, request context, typed response blocks, provider/model metadata, trace ID, error code, and retryability | Deterministic local adapter unless an endpoint is configured |
| Shopping project | Project ID, title, owner/session, product IDs, optional budget/currency, timestamps, and persistence operations | Component state only; not persisted |
| Merchant identity | User ID, tenant/store ID, roles, permissions, and authentication/session lifecycle | Demo gate only |
| Operations run | Run ID, request, status, proposal, policy checks, event log, actor, timestamps, idempotency key | In-memory local state |
| Policy evaluation | Versioned rules, authoritative cost/price inputs, margin and discount checks, reason codes | Local deterministic rules over synthetic data |
| Ratings/reviews | Verified source, rating scale, count, review provenance, moderation state, and freshness timestamp | Not implemented; no values should be inferred |

## Recommended API behavior

- All network-backed reads and writes should be asynchronous and return typed success/error states.
- Quote and checkout-related prices, discounts, inventory, and policy decisions must be computed/validated by the trusted backend, not trusted from browser state.
- Include currency explicitly with all monetary amounts; current demo contract uses integer cents and USD formatting.
- Product and bundle responses should include stable IDs and an updated/version timestamp so stale cart or proposal data can be detected.
- AI responses must validate against the existing `Block` union before rendering. Unknown block types should produce a safe error/fallback rather than being silently treated as trusted data.
- Sensitive merchant actions require server-side authorization, idempotency, audit events, and explicit approval policy.

## Fields not added in this pass

No backend-shared type fields are proposed as mandatory changes yet. The current baseline does not specify a backend API schema, currency model beyond the demo USD formatter, quote lifecycle, authentication provider, or persistence contract. Those decisions should be agreed with the backend owner before changing `types.ts`.
