# Rezalee R2 Known Issues

Last updated: 2026-12-12

## Data and analytics

- The default Rezalee catalog and 90-day order history are deterministic synthetic demo records. AI Hub marks synthetic order counts and synthetic catalog product counts in every view. Do not present these as live merchant performance.
- AI Hub reads the latest 5,000 orders, the latest 100 workflow runs and the latest 40 audit records. Order lines are indexed once per request for bundle aggregation. The API labels when the order history reaches its 5,000-record cap; pagination is not implemented.
- The 7-day forecast is a simple trailing 7-calendar-day revenue average multiplied by 7. It is an estimate, not a predictive model; it does not model seasonality, campaigns, inventory constraints or demand changes.
- Bundle performance means multi-product order co-occurrence. It is not proof of causal cross-sell lift or a curated bundle's conversion rate.
- Days of cover is on-hand stock divided by average daily units sold in the selected period. It is not derivable when no units were sold. There is no supplier lead-time or reserved-stock data.
- Stockout risk uses the existing 5-unit low-stock threshold. Relative overstock is a heuristic (>2× category median stock), not an optimized replenishment policy.
- ABC classification uses cumulative recorded product revenue: A through 80%, B through 95%, C thereafter. It is a transparent classification heuristic.
- The rule what-if simulator models one unit per catalog SKU. It does not assume volume response, revenue uplift or customer elasticity.
- Non-synthetic order discounts are allocated proportionally across order lines for category/product margin reporting; rounding can create small per-category differences from the order-level total.

## Commerce and workflow

- Customer checkout is demo-only. It records an order and decrements demo inventory, but no payment is collected and no payment provider is connected.
- Customer bundle discount tiers are optional seller-authored fields in the existing JSONB rules value. No default discount schedule is configured. If no tier is configured, the customer receives no bundle discount.
- Customer demo checkout currently classifies a multi-product cart as a bundle quote. A future grouped-cart model should preserve explicit bundle boundaries so unrelated cart items cannot be treated as one bundle accidentally.
- The DB-level regression covers quote → order → seller order query, idempotency and stock rollback. A full browser E2E smoke (chat → bundle → cart → checkout → seller order) has not been run or added.
- The recommendation queue contains existing persisted workflow runs awaiting approval. It is not a new proactive recommendation-generation engine.
- Editing a pending proposal revalidates it and records an audit event; it does not execute. Approval remains the only execution path.

## Authentication and persistence

- Merchant authentication is not implemented. Existing operator APIs remain protected by `OPERATOR_TOKEN`; in production they fail closed if it is not configured. AI Hub offers an in-memory token field for its own requests, but the token is not persisted and the other existing Workspace operator actions do not yet share that field.
- The seller Rules page's remote save and existing product-edit actions still rely on the current operator API authentication behavior. A unified merchant login/session is planned, not implemented.
- AI service session/memory state is process-local and expires by idle TTL/cap. It is not shared across multiple workers or persisted to a database.

## Unsupported reference patterns

No reliable data currently exists for customer segmentation, churn, cart abandonment, returns, vendor scorecards, logistics/shipping, fraud, payment risk, reviews, localization workflows or campaign attribution. Those IntelliCart patterns are intentionally not implemented.

## Verification

- R2-B2 source syntax checks passed, but full TypeScript, ESLint, Vitest, Next build and Python pytest were not successfully executed in the authoring runtime because required dependencies were absent. Run `scripts/verify-r2.ps1` in the local Windows checkout to execute the full non-browser verification set and collect logs. See `docs/R2_B2B_REPORT.md` for the authoring-runtime output.
- Live Gemini/OpenRouter smoke and the 12-scenario live eval mode require the user's API keys and a running web catalog. They have not been run here.
