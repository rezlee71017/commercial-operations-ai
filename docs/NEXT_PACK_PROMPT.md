# Prompt for ChatGPT: Rezalee Pack B+C+D

You are building on the attached Rezalee repository (Pack A is already applied and passing: 236 vitest, 52 pytest, tsc clean).
Read `docs/REZALEE_AUDIT_AND_PLAN.md` and follow its section 0.

This is not an "add more widgets" task. Restructure and replace weak UI. Do as much as you can, to a finished standard.

## Ownership
- You: UI, components, client logic, catalog data, image tooling, tests.
- Not you: database schema, migrations, auth, provider code. If you need data or an endpoint that does not exist, write it in `app/src/design/rezalee/DATA_NEEDS.md` and show an honest empty state. Never fake numbers.

## Deliver in this order. Finish and test each stage before the next.
1. **Design system** (audit section 7): semantic tokens, shared Button, Card, Input, Table, Modal, Badge, Tabs, EmptyState. Remove the `!important` hex overrides in `rezalee.css` and the hardcoded hex classes. Neutral charcoal dark mode, green for identity, orange for primary actions and AI. Light, dark and system.
2. **Storefront**: new home hierarchy, header, category and product cards, product detail, compare (readable in both themes), cart drawer. Mobile, 1366px and 1920px. No dead buttons, no "Animation slot" placeholders, no debug pill.
3. **AI Mode** (sections 3 and 4): sidebar with history, search, context and settings; large composer with stop, retry, edit; product, comparison, bundle and clarifying-question blocks; bundle building inside chat using the existing `/api/customer/bundle-quote`; actions need a click. Remove the standalone 4-step bundle section from the home page.
4. **Seller** (section 5): navigation Overview, Products, Approvals, Analytics, Rules, Settings. Merge Catalog+Inventory into Products; merge AI Hub+Insights into Analytics with real charts from existing APIs. Move features before deleting old tabs. One approval queue only.
5. **Settings** (section 6).
6. **Catalog** (section 8): Phones, Tablets, more Laptops, monitors and accessories, about 160 products in total, with spec schemas per category, real compatibility relations, and `cost` values. Fictional brands. No price or stock claims inside text fields.
7. **Images**: extend `scripts/fetch_product_images.py` (Pexels and Pixabay keys from environment): a specific search query per product, no photo used twice, resumable, rate-limit aware, records source and licence in `_credits.json`, and writes an HTML contact sheet to review and reject wrong photos. You cannot download images yourself; do not claim that you did.

## Must keep working
Goal-based bundles, approve → `/api/bundles` → storefront, operator token header, idempotent checkout, per-conversation memory, existing localStorage keys, all existing tests.

## Delivery
One zip per stage with only changed and new files (repository paths), a list of files to delete if any, and a report: each item as IMPLEMENTED+TESTED, NOT TESTED, PARTIAL, MOCK or BLOCKED, with real command output. If you run out of capacity, stop after a complete stage and say what remains.
