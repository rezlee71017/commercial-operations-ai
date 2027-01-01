# Phase 04: seller workspace

## Navigation map (12 tabs -> 6 sections). Old addresses still work.
| Before | Now | Address |
|---|---|---|
| Overview | Overview | /studio |
| Products (stock, CSV, bulk edit) | Catalog > Products | /studio/products |
| (new) | Catalog > Data quality | /studio/data-quality |
| Product analysis (inside Analytics) | Catalog > Product analysis | /studio/product-analysis |
| Demand | Growth > Demand & offers | /studio/demand |
| Bundles | Growth > Bundles | /studio/bundles |
| Promotions | Growth > Promotions | /studio/promotions |
| Customers | Customers > Segments & campaigns | /studio/customers |
| Feedback | Customers > Feedback | /studio/feedback |
| Orders (orders, quotes, returns) | Orders & service | /studio/orders |
| Operations copilot (on Overview) | Intelligence > Seller agent | /studio/assistant |
| Approvals | Intelligence > Approvals | /studio/approvals |
| Analytics | Intelligence > Analytics | /studio/analytics |
| Rules | Intelligence > Rules (what-if simulator moved here) | /studio/rules |
| Settings | Intelligence > Settings | /studio/settings |
| Quick-start workflows (Overview) | Growth > Bundles | /studio/bundles |

## Added
- Seller Intelligence Agent: 8 typed read-only tools, proposals sent to the existing approval screens.
  With AI_SERVICE_URL and a provider key a model picks tools and writes the answer; an answer with a
  figure not found in the data is discarded. Without a model, keyword rules answer. Cost and margin columns
  are not sent to the model. English only.
- Segment campaigns: segment -> products -> proposal -> margin check -> approval -> promotion -> results.
- Promotion results: units while it ran against the same time before (not proof of cause).
- Data quality view. "Buys most" column in the customer table.
- Discount ribbon: red with gold text, three sizes by discount, accessible label.

## Fixed
- Seller bundle "Submit for approval" went through the SHOPPER agent and could change the products.
  It now queues exactly the chosen products (POST /api/operator/proposals).
- The server now refuses bundles the approval screen would block (no recorded relationship).
- Recharts width(-1) warnings.
- Mobile: the seller sidebar filled half the screen.

## Limits
- Customers are simulated. No email or SMS.
- A campaign is a promotion visible to every shopper, not only the segment.
- The model path of the seller agent is tested with a fake model only, not with a real provider.
- The older two-product "win-back pack" button is kept; it still publishes in one click.
- No merchant login yet (Phase 05).
