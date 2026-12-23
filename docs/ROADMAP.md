# Rezalee roadmap

Current plan: [PLAN.md](PLAN.md).

Everything here is a PLAN unless marked done. Budget: $0. Each phase ends with tests, a browser check, commit and push.

## Phase 1: Real data and a clean look (now)
1. Load the Supabase database (`npm run db:setup`).
2. Browser pass over every page; fix what it finds.
3. Product images for the whole catalog.

## Phase 2: Demand signals
- Record search, product view, compare, add to cart, AI question (no personal data, random session id).
- `POST /api/events` with validation and rate limit, stored in `demand_events`.
- Seller page: top searches, searches with no result, viewed-but-not-bought, low stock with high interest.
- Done when a customer action shows up on the seller page.

Status: demand signals, starter packs, setup guide and the bought-together report are built and unit tested; browser check pending. Still open from Phase 3: one-click approval from a suggestion, and the LLM comparison.


## Phase 3: Seller flow and "bought together"
- One path: signal -> suggestion -> rule check -> approve -> bundle visible to customers.
- Python: association rules (support, confidence, lift) over order history, labeled synthetic.
- Python: evaluation set comparing rules-only, LLM, and LLM + policy layer (the research question).

## Phase 4: Starter Packs and setup guide
- Starter Packs built by the policy engine from seller-approved bundles.
- After checkout: a setup checklist from product specs and compatibility data.

## Phase 5: UI/UX redesign
- One type scale, one spacing scale, fewer cards and borders, real product photography, less decorative copy.
- Page by page: home, product, AI Mode, seller. Compare before and after.

## Phase 6: Own model
- Task: customer sentence -> JSON (category, budget, use case, must-haves).
- Baselines: current rules and a hosted LLM. Then LoRA fine-tune of a small open model on a free Colab/Kaggle GPU.
- Keep it only if it beats the baselines on a held-out set. Hosting for free is an open question.

## Phase 7: Always online
- Candidate: Netlify free plan (hard monthly limit) with Supabase. Not tried yet.
- Before going public: protect merchant endpoints.

## Ideas from other projects
- anthropics/commerce-agents: staged merchant changes with approval, and an eval suite for agent behaviour.
- Universal Commerce Protocol: a machine-readable catalog so outside agents can read the store.
