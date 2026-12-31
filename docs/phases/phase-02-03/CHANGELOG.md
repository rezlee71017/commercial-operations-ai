# Phase 02 + 03: seller loop and evaluation

## Added
- "Today's actions" on the seller Overview: restock and slow-stock suggestions from stock, order history and store rules. Approve or dismiss; nothing changes before that.
- Demand forecast: three simple methods, backtested on the last 14 days; the one with the smallest error is used and shown.
- Real promotions (new `promotions` table, migration 0005): pending -> approved -> withdrawn. The margin rule is checked on save, on approval and whenever prices are calculated. Approved ones change bag and checkout totals.
- Evaluation: `EVAL_SYSTEM=baseline` (keyword rules) and policy-gate counts in every run.

## Fixed
- Seller promotions were browser-only drafts that never changed a price.
- Restock, briefing, pricing, audit and review buttons sent free text to the shopper bundle agent, which cannot do those jobs.
- The command center's restock and discount commands did the same; they now open the matching page.
- minimatch advisory (`npm audit fix`, no forced upgrades).

## Removed
- "Daily briefing" and "Reorder planner" cards (replaced by Today's actions), four misleading "submit to AI" buttons, and the local-only promotion drafts.

## Known limits
- Order history is synthetic, so suggestions and forecast error describe sample data.
- Restock only records stock; no supplier is contacted. Operator routes use OPERATOR_TOKEN, not seller accounts.
- 4 moderate npm advisories remain (esbuild through drizzle-kit, development only; the fix is a breaking downgrade).
- Submitting a seller bundle draft, and the Overview copilot, still use the shopper bundle agent, which may propose different products; review in Approvals.
