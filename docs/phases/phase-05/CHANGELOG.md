# Phase 05: cart fix, store discounts, seller rebuild and CRM

## Fixed
- A ready pack containing a sold-out product was offered and then refused with "Seller rules could not validate this quote". Such packs are no longer offered, and the message now names the real reason.
- Compatibility is read in both directions (a link recorded on either product counts).
- A purchase at the listed price is no longer refused by the minimum-margin rule, which limits discounts only.

## Added
- Starting discounts, added once on the next start: sales on most in-stock products and ready packs, all within the store rules. Withdraw them in Growth > Promotions and Demand & offers.
- Discount ribbons and struck-through prices in the shop, the bundle builder and AI Mode.
- Overview: bundle request box (restored) and "Running out first".
- Customers > Customer list: search, filter, sort, CSV, profile, suggested next products, notes and follow-ups.
- Analytics: stock forecast, reorder list and forecast error against a naive baseline.
- Settings: AI connection panel. Sidebar lists every view.

## Not included
Merchant login, deployment, LangGraph seller agent, agent tracing, H2O/Evidently/MLflow, UI redesign, product photos.
