# Rezalee plan (updated 2026-12-26)

## Product decision
Rezalee is an agentic shopping and seller-operations layer for **tech setups** (desk, gaming, creator, calls, travel). One narrow area done well beats a general store with a chat box. The catalog stays as it is.

Rule for both sides: **the AI proposes, rules check, a person approves.**

## Constraints
No money, no payment card. Deadline is close. The site is finished and fixed first; database and deployment come last and may be skipped. Demo runs locally.

## Built and checked in a browser (no model key)
| Part | Content |
|---|---|
| A. Shopping mission | Goal, budget, owned items, swaps, one shared plan across store, product page, bundles and AI |
| B. Commands | Quantities, budgets, several items, typos, cart edits, search, compare |
| C. Seller loop | Shopper demand, proposals, approve/reject/withdraw with rule check and audit, discount applied by the server at checkout |
| D. Smarter answers | Battery, weight, price, compatibility, "which is better for travel" from recorded fields |
| E. Memory and alerts | Editable preferences, owned items, price and stock watches |
| F. Compatibility | Plans avoid recorded conflicts and show confirmed pairs |

Not verified: a live model, Windows run of the latest version, the Colab notebook.

## Added 2026-12-26
- Bundle builder rebuilt on the shared planner (goal, budget, tier, swap, owned items, live fit checks).
- Bulk price: published volume tiers, seller offer checked against margin rules, buyer accepts or declines (browser-only demo; offer prices are not applied at checkout).
- Own intent classifier (`ai-service/intent/train.py`): 23/28 on held-out phrasings, synthetic training text; runs in the browser when command rules miss.
- Wishlist and account icons replaced.

## Stages (agreed 2026-12-26)
1. Shared shopping context and shopper fixes. Done: shared plan between Bundles and the store, Saved vs Account, compare differences, out-of-stock buttons. Open: separate "For you" further.
2. AI Mode: free chat (needs GEMINI_API_KEY in app/.env.local), rich outputs, eight distinct quick starts, memory.
3. Seller. Done: periods 1D-1Y on labelled sample data, scenario-to-approval loop with simulated result, command shortcuts, dismissible notice, CSV help. Open: navigation regroup, CRM segments, analytics speed.
4. Catalog. Done: 20 connected appliances with hub and power checks. Open: product photos, more networking and smart home.
5. UI rebuild with a new light theme. 6. Release.

## Order of work (updated 2026-12-26)
Customer side, then seller side with AI alongside both, then images, then UI redesign, then database, tests and deployment.

| Step | Content | State |
|---|---|---|
| 1. Customer logic | Compatibility for every pair, gear memory, two distinct alerts (product price target, whole-setup total), list upload and download, shop filters, bulk price request | Delivered |
| 2. Seller operations I | Products (Bulk CSV explained, file tools), overview periods (1d to 1y, applied on click) with insight charts, dismissible notices, command palette with common choices, labelled demo data so no screen is empty, fast Analytics | Next |
| 3. Seller operations II | One flow for bundles, demand, promotions and approvals; CRM (customers, segments, follow-ups); clearer Rules and Settings; agent actions that wait for approval | Planned |
| 4. AI for both sides | AI Mode shows the same tools, one memory, live model check, files and voice input, modular actions for later role-based access | Planned |
| 5. Catalog and images | One catalog file to add, remove or replace products; then images | Planned |
| 6. UI redesign | One setup flow instead of three, one floating button, rotating hero, account area | Planned |
| 7. Release | Database if time allows, tests, deployment, repository tidy-up, report and demo | Planned |

Rules for every step: no screen reloads or jumps, no empty demo screens (sample data is labelled), no control that does nothing.

## What the research changed
Adopted: narrow positioning, compatibility inside recommendations, explainable suggestions, consent-based memory, seller approval, success measures (part 2).
Deferred: external agent protocols, email or SMS, multi-tenant accounts, self-hosted models, A/B testing (needs real visitors).
Not relied on: hosting and free-tier claims in the research, because they disagree with each other and with what happened on this project (Render asked for a card). Check on the provider's own page before using any of them.

## Hosting (decide at the end)
| Option | Use | Risk |
|---|---|---|
| Cloudflare quick tunnel | Demo day: whole system from the laptop | Laptop must stay on; reachability to be tested |
| Render | Best technical fit for website plus Python | Asked for a card on this account |
| Northflank | Both services in containers | Card requirement unclear |
| Netlify | Website only | No Python service; needs the online database |

Models: keep the Gemini free key already supported; other providers are optional fallbacks. The site works without any model.

## Known issues
- `npm audit`: 4 moderate, all from a development-only tool (drizzle-kit → esbuild). The forced fix would break it, so it stays.
