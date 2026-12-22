# Rezalee: Audit and Work Plan (2026-12-12)

Base: branch `feat/ai-integration`, commit `dbf3c4d`.

## 0. Rules for any engineer or AI working on this repo
- The product name is **Rezalee** everywhere (UI, docs, prompts, code strings). Today the code mixes `Rezalee` and `ReZalee!`. Keep existing storage keys and DB identifiers unless a migration is provided.
- AI proposes, deterministic rules validate, a human approves. The customer never sets a discount.
- No invented prices, stock, ratings or metrics. Synthetic data is labeled. Money is integer cents.
- No Groq. No real payment. Keys stay server-side and out of git.
- Keep the 195 tests passing. No reset, no destructive migration.
- Report each item as: IMPLEMENTED + TESTED, IMPLEMENTED NOT TESTED, PARTIAL, MOCK, or BLOCKED.

## 1. Verified state
- `vitest`: 195 passed (36 files). `tsc`: 0 errors. `eslint`: 0 errors, 3 warnings.
- Dev server runs; `/api/products` serves 100 products in 9 categories.
- Not verified here: production build (Google Fonts unreachable in the audit sandbox), Python tests, live LLM calls.

## 2. Bugs found (code read and screenshots)

| # | Severity | Problem | Cause | Fix / done when |
|---|---|---|---|---|
| B1 | Critical | AI Mode shows "AI unavailable" | Likely `AI_SERVICE_URL` unset or Python service down. Also `NEXT_API_URL` defaults to port 3000 while the app is run on 3100 | Both set, live answer without the offline badge; a visible status indicator |
| B2 | Critical | Agent search finds nothing for "headphones", "earbuds", "keyboard", "mouse" | `ai-service/app/tools.py` searches only name + category | Search name, brand, kind, category, specs; tests for these words |
| B3 | Critical | Agent cannot compare features | `_view()` drops brand, kind, specs | Return them |
| B4 | Critical | Two separate approval queues | Overview/Approvals use in-memory `runs`; AI Hub uses DB `/api/runs` | One DB-backed queue that survives refresh |
| B5 | Critical | Bundle goal is ignored ("headset" gives a keyboard/mouse/hub set) | `BundleSection` picks one of two templates by regex | Items chosen from catalog by goal + budget, then validated |
| B6 | High | Follow-ups lose the topic ("Better specifications" returns a SIM adapter) | Offline matcher regex misses the phrase; `previousRequest` is a global shared by all chats | Per-conversation state; every suggestion chip has a test |
| B7 | High | Seller copilot is simulated | `submit()` in `RezaleeApp.tsx` uses a regex and local state | Use `/api/run` |
| B8 | High | Cart shows an old order message ($128) under a new $227 bag | `addBundle` clears the error but not `checkoutMessage` | Clear on any cart change |
| B9 | High | Logo is broken | `UI.tsx` requests `/brand/rezalee.png`; only `rezalee.svg` exists | Add a PNG made from the original artwork (SVG text depends on installed fonts) |
| B10 | High | Compare highlights unreadable in dark mode | `bg-emerald-50/70` is not covered by the dark overrides | Theme tokens; contrast at least 4.5:1 |
| B11 | Medium | Validation lists `products_exist` and `stock_available` twice | Two check lists merged in the quote | Each rule once, with a human label |
| B12 | Medium | Static text "Within a $150 budget", "Out of stock; above $150" | Hardcoded in product data | Derive from price and stock |
| B13 | Medium | Wrong photos (hub shows a keyboard, tripod shows a cake) | 35 unique image URLs for 100 products | See section 8 |
| B14 | Medium | Insights (4 sample orders) and AI Hub (54 orders) disagree | Different data sources | One source: the database |
| B15 | Low | Debug pill "Catalog: database" and "Animation slot" placeholders are visible | Dev-only UI | Hide; add real empty states |

## 3. AI Mode (separate full workspace)
- Layout: left sidebar (new chat, search, history, projects, Context, Settings), centre conversation, optional right panel for compare or bundle detail.
- Context lives in the sidebar, not an overlay: budget, categories, brands, cart, viewed, compared. Editable and clearable.
- Composer: large input, suggested starting tasks, stop, retry, edit last message.
- Result blocks: product cards, comparison table, bundle card (items, total, rule checks, approve), one clarifying question, tool steps from real backend events.
- Memory per conversation; saved preferences only when the user states them.
- Actions (add to cart, apply bundle) always need a click from the user.
- AI Mode entry button is orange.
- Later: attach an image, voice input.

## 4. Bundles inside chat
- Remove the standalone 4-step section from the home page. "Build a bundle" opens AI Mode with a bundle starter.
- Flow: goal + budget -> agent searches -> server quote (`/api/customer/bundle-quote`) -> editable bundle card -> user approves -> cart.
- Customer sees plain results (price, compatibility, stock, seller discount). Internal rule names and margin stay on the seller side.

## 5. Seller side
New navigation: **Overview, Products, Approvals, Analytics, Rules, Settings**.
- **Products** (Catalog + Inventory): one table with image, price, stock, status, margin; inline edit; bulk edit; filters; low-stock view; product drawer.
- **Overview**: only what needs a decision today.
- **Approvals**: the single DB queue, with history.
- **Analytics** (Insights + AI Hub): tabs Sales, Inventory, Bundles, Demand. Charts: revenue and orders trend, margin trend, revenue by category, top and slow products, days of stock cover, frequently bought together, proposal funnel, unmet requests (needs a new table), discount what-if. Date range, drill-down, CSV export. Every chart states its data source. Forecasts are labeled estimates.
- **Rules**: margin, max discount, bundle tiers, preview of what a change blocks.
- Merge in steps: move existing panels first, verify parity, then delete the old tabs.

## 6. Settings
- Shared: theme (light, dark, system), reset demo data.
- Buyer: stated budget and brands, memory on/off, clear history.
- Seller: low-stock threshold, AI provider status (never show keys).

## 7. Design system
Root cause: dark mode is built from `!important` overrides of hardcoded hex classes. Replace with tokens used by every component.

| Token | Light | Dark |
|---|---|---|
| background | #F7F4EE | #111416 |
| surface | #FFFFFF | #1A1F21 |
| text | #17211F | #F2EFE9 |
| muted | #5E6B68 | #A7B0AE |
| border | #E4DED2 | #31383A |
| brand green | #073B33 | #4FAE8E |
| action orange | #C4521A | #F07A3C (dark text on it) |
| info teal | #1F6F8B | #4DA3C7 |
| success | #1F7A55 | #4FAE8E |
| warning | #9A6200 | #E0A03A |
| danger | #B23A2A | #E2675A |

- Neutrals carry the page; green is identity; orange is for primary actions and AI.
- Charts need a 6-colour set, not shades of green.
- One card, button, input, table and modal style. Check 1366px, 1920px and mobile. Fix the off-centre workspace layout on wide screens.

## 8. Catalog and images
- Add categories Phones, Tablets, Laptops. Target about 160 products: phones 16, tablets 10, laptops 12, more monitors, mice, keyboards, chargers, audio.
- Replace items with little comparison value. Keep fictional brands and the synthetic label.
- Each category gets a spec schema (phone: screen, chip, RAM, storage, battery, camera, weight) and compatibility relations.
- One local file per product in `app/public/products/<id>.webp`, source and licence in `_credits.json`. Use licensed sources only. The existing fetch script has covered 7 products so far.

## 9. Work packs
| Pack | Content | Items |
|---|---|---|
| A | Fixes and real AI: search, specs, bundle tool, env/port, status badge, one approval queue | B1-B8, B11, B12 |
| B | Design tokens, logo, AI Mode, bundles in chat | B9, B10, B15, sections 3, 4, 7 |
| C | Seller: Products, Analytics, Settings | B14, sections 5, 6 |
| D | Catalog, images, polish, demo script | B13, section 8 |

## 10. Prompt for ChatGPT (Pack A)
> You are working on the attached repository of Rezalee. Read `docs/REZALEE_AUDIT_AND_PLAN.md` first and follow section 0.
> Implement Pack A only: B1-B8, B11, B12. No visual redesign.
> For each bug, confirm the cause in the code before changing it; if the audit is wrong, say so.
> Add or update tests for every fix (vitest and pytest).
> Return one zip with only the changed and new files, keeping repo paths, plus a report: files changed, status label per item, commands run with their real output, and what you could not test.
