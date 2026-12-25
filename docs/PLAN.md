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

## Next, one small part per delivery
1. **Fixes from your test** plus a live model check (`npm run doctor`).
2. **Seller results:** plans created, added to bag, ordered; how often each offer was used.
3. **Product pictures:** fill the store through the Image Studio.
4. **UI redesign:** home page, one product card, remove duplicated old sections (uses the pictures).
5. **Demo:** scenario page, reset button, report and video material.
6. **Optional:** read-only catalog for outside agents (schema.org product data).
7. **Last, only if time:** online database, then deployment.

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
