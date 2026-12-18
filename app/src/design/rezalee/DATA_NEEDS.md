# Rezalee R4 — integration boundaries and data still required

The UI is intentionally separated from API/database ownership. No API routes, core services, database schema, migrations, auth/proxy code or AI-service provider code were changed in R4.

## Available server-backed paths used by the UI

- `GET /api/products`: catalog and current server prices/cost/stock fields.
- `PATCH /api/products/[id]`: existing single-product price/stock editing path.
- `GET /api/operator/orders`: seller order list and order lines.
- `GET /api/operator/ai-hub`: existing operational analytics and audit data.
- `GET /api/bundles`: published bundle records, where available.
- Existing workflow run APIs: proposal creation, validation, approval, rejection and execution.
- Existing customer bundle quote and checkout endpoints: server-side quote and idempotent simulated checkout.

## Implemented browser-local repositories / previews

- Versioned local repositories now cover customer preview orders, multi-unit quote requests and return requests. They share data between storefront and seller workspace in the same browser only.
- Customer addresses, preferences, wishlist, price alerts, AI memory preferences and seller workspace preferences are browser-local.
- Customer preview order history is recorded only after the existing checkout endpoint succeeds. It is not a payment, fulfilment or carrier booking.
- Seller customer profiles and feedback records are illustrative seeded records flagged `isSynthetic`; the About disclosure explains data provenance.
- Feedback replies are editable local drafts; they are not sent to customers.
- Promotions can be drafted locally with a margin preview. They do not change storefront prices, discount totals or checkout.
- Quote requests and return requests are local records, not remotely transmitted seller requests.
- Product CSV export is available. CSV import is validated and previewed; applying it is blocked for non-live catalog rows. Bulk stock edits are available only for live inventory records.
- Product saved views and seller preferences are browser-local.
- Demand funnel, no-result searches and weekday/hour activity charts use real browser-local interaction events only. They are not cross-customer analytics.

## Server/API work required to complete the remaining production workflows

1. **Catalog provenance and inventory**
   - Replace seeded catalog products with merchant-owned records and mark them `isSynthetic=false` only after real source data is loaded.
   - Add reserved/available stock fields and inventory adjustment audit records.
   - Add product archive state and safe bulk-edit/import endpoint with row-level validation and partial-failure reporting.
   - Add product sales-history endpoint and stock-health/day-cover aggregation from verified orders.

2. **Customer identity and account**
   - Authenticated customer profile and address CRUD.
   - Customer-scoped order history and tracking timeline.
   - Reorder quote endpoint using current catalog, inventory and seller rules.
   - Return authorization, refund state and carrier-label workflow.
   - Persistent wishlist, price-drop/back-in-stock alerts and notification delivery.
   - Persisted AI memory controls and export/delete-my-data endpoint.

3. **Commerce services**
   - Shipping methods, delivery estimates, shipping rates and free-delivery threshold from server policy.
   - Gift-service support and gift-note persistence.
   - Promotion/coupon validation endpoint that returns the exact server-chargeable total and discount breakdown.
   - Multi-unit quote request create/list/update endpoint with seller-side ownership and status transitions.
   - Shareable cart/setup token endpoint; raw product IDs in a URL are only a same-catalog preview and are re-quoted on import.
   - Payment provider and fulfilment integration. Until then checkout remains simulated and contains no card fields.

4. **Seller operations**
   - Order detail timeline, status mutation and bulk status-change endpoint with audit log and idempotency.
   - Customer identity, segments computed from verified order history, LTV and customer export.
   - Verified review/Q&A inbox, sentiment or moderation service, reply-send endpoint and archive/flag actions.
   - Promotion create/schedule/pause/publish endpoint with server margin enforcement.
   - Bundle publish/unpublish and per-bundle performance/attribution endpoints. Existing GET `/api/bundles` does not provide an unpublish action.
   - Server-backed saved views, dashboard widget order and notification preferences.
   - Persisted events aggregation for cross-user funnel, unmet demand, attach rate and time heatmaps. Current event analytics are browser-local.

5. **Analytics**
   - Separate verified commercial data from `isSynthetic` and preview checkout records at the API/query layer.
   - Add server-generated revenue/orders dual series, stacked category mix, ABC Pareto, stock-health heatmap, days-of-cover, price-vs-margin scatter, hour/weekday aggregation, bundle attach rate, segment mix, funnel and unmet-demand datasets.
   - Every aggregate must expose its source window, excluded record counts and data-quality metadata. UI hides commercial KPIs where the available dataset is synthetic or preview-only.

6. **Images**
   - Set either `PEXELS_API_KEY` or `PIXABAY_API_KEY` in the environment and run `python scripts/fetch_product_images.py`.
   - The script searches by product type, filters obvious type mismatches where provider metadata allows, avoids duplicate source images, resumes from its credits manifest, records provider/source/license metadata and writes an HTML contact sheet for human review.
   - No new image IDs or unverified remote image URLs were inserted in R4. Products without a verified photo continue to use designed category fallback artwork.

## Explicit non-goals in this UI-only delivery

- No card/payment collection, real shipment, refund or carrier booking.
- No client-side discount calculation that changes the charged total.
- No fabricated live inventory, delivery estimate, customer identity, review sentiment, sales history or cross-user demand metric.
- No provider keys or secrets in browser storage.
