# Rezalee plan, two weeks from 2026-12-22

Status words follow docs/R6_COVERAGE_MATRIX.md. Everything below is a PLAN unless it says otherwise. Budget: $0.

## 1. Order of work (small batches, each ends with commit + push)
| Batch | Content | Result you can check |
|---|---|---|
| r7a/r7b/r7c (done in code) | DB error messages, Render web service, Shop by Need, quiz, verdict, gaps, upgrades, glossary, Gift Finder, My Setup | `npm test` 341 pass; click through the "Build a bundle" page |
| r7d | Demand signals: record quiz, gift and My Setup use with the existing `trackEvent`, show "what shoppers ask for" in the seller Analytics tab | seller sees real counts from real events, labelled demo when synthetic |
| r7e | Seller flow: merge Catalog and Inventory under "Products" (one table, two edit modes already exist), Rules page shows a live preview of the storefront effect | change a rule, see which bundles are blocked |
| r7f | Python: evaluation set + association-rule bundle suggestions from order history | pytest + a seller card "often bought together" |
| r7g | GitHub cleanup (section 4), README truth table, tag v0.1-demo | clean repo, one default branch |
| r7h | Images (section 6), deploy, demo script | live URL or tunnel, 10-minute demo |

## 2. Seller side: what is worth adding (ranked by value per effort)
1. **Demand signals** (r7d). Needs the quiz, gift and setup events; the `demand_events` table already exists (migration 0003). Gives the seller something a normal admin panel does not: what customers want but the catalog cannot satisfy ("no setup found" counts).
2. **Rule preview.** When the seller edits margin or discount rules, show how many current bundles and quotes would be blocked. Pure function over existing `evaluateProposal`; easy to test.
3. **One Products page.** Catalog and Inventory are the same list with two edit modes in the code (`editMode`). Present them as one table with a "Stock" and a "Details" toggle.
4. **Restock list.** Low-stock and days-of-cover already exist in AI Hub; expose them as a to-do list with a CSV export.
5. **Approvals inbox polish.** Fewer clicks: approve/reject from the list, keep the audit trail.
Not worth it now: payments, shipping, fraud, segmentation. There is no data for them (docs/KNOWN_ISSUES.md).

## 3. Running the whole site for free
Facts checked on 2026-12-22 from the vendors' own pages: Render free web service needs no card in its docs, sleeps after 15 minutes, restarts lose local files, 750 hours per month per account. On your account Hugging Face Docker Spaces are locked as Paid, so they are out.
- **Database:** keep the embedded database (PGlite). It needs no account. On a free host it resets on restart, so orders are demo orders and the catalog is rebuilt on boot. Say this in the demo. A hosted Postgres stays optional and later.
- **AI:** the Python service keeps Gemini as first provider and falls back to the other free keys. Put keys only in Render environment variables, never in git.
- **Order to try:** (1) Render dashboard, New, Blueprint, branch with `render.yaml`. If it asks for a card, stop. (2) Demo from your laptop with `npm run dev` plus the Python service and a free Cloudflare quick tunnel for a public link. (3) Record the demo video from the laptop either way.
- **Keep-warm:** `.github/workflows/keep-warm.yml` already pings the services; it matters only on a sleeping host.

## 4. GitHub cleanup (nothing here has been executed)
Facts from `git ls-remote`: 20 branches (13 Dependabot, 6 feature, main) and 7 tags (5 `archive/*`, 2 `backup/*`).
1. Safety: tag the current state `backup/pre-r7-cleanup` and download a mirror: `git clone --mirror <url>`.
2. One integration branch: merge `feat/r6-gemini` plus the r7 work into `main` through a single pull request. Check `feat/ai-integration`, `feat/bcd`, `feat/chat-gallery-batch-ab`, `feat/db-prep`, `feat/r4-storefront-seller` with `git branch -r --no-merged origin/main`; anything with unique commits gets a decision (merge or archive tag), everything else is deleted.
3. Dependabot: do not merge 13 branches. Run `npm audit` in `app/`, update in one commit, run the tests, then close the Dependabot branches. Major jumps (eslint 10, vite 8, hono 4/2) go one at a time or wait until after the demo.
4. Files to review for removal from the tree: `archive/` (two zip files, 128 KB), `docs/archive/`, `tree.txt`, `MANIFEST.txt`, `rezalee-ui-snapshot.txt`. Keep what you cite in the report; the zips are already preserved by the `archive/*` tags.
5. Structure to end with: `app/` (web), `ai-service/` (Python), `docs/` (README, DEPLOY, decisions, this plan), `scripts/`, `deploy/`. One README with the status table; delete reports that are fully superseded.
6. Settings: protect `main` (pull request, tests must pass via `ci.yml`), turn on squash merge only, auto-delete merged branches.
7. Release: tag `v0.1-demo` on the demo commit.

## 5. More Python (for learning and for the resume)
Pick three, in this order; each is small and testable.
1. **Evaluation harness** for the agent: a golden set of 30 shopper requests with expected product kinds, run in pytest and reported as a number. Teaches testing AI systems; strongest interview story.
2. **Association rules** (`pandas`, `mlxtend`) over order lines: "often bought together" with support, confidence and lift. Must be labelled synthetic while orders are synthetic.
3. **Demand forecast** (`statsmodels` Holt-Winters) per category on the order history, shown next to the existing simple 7-day estimate, with the error on a held-out week.
Later: TF-IDF product search with `scikit-learn` (CPU, no GPU), then your own small classifier for shopper intent (the NLU already scores 96% on 26 sentences; grow the set first).

## 6. Product images (about 20 per day)
Pipeline exists: `scripts/r6/import_ai_images.py`.
- Name each file with the product id first (`m12.png`, `m12_v2.png`). Ids are in `docs/IMAGE_PROMPTS.md`.
- Option A, you run it: `python scripts/r6/import_ai_images.py --folder "D:\images\approved" --review`, check the page, run again without `--review`, commit.
- Option B, I run it: zip the approved folder, upload the zip in this chat; I run the importer on a fresh clone and return one zip with the converted `.webp` files and the updated `productImages.ts`.
- Order: tier 1 first (36 most visible products). At 20 per day all 160 take about 8 days.

## 7. Site optimisation checklist
- Images: importer outputs 1024 px webp; add a smaller size for cards (`sizes` on the image tag) so lists load fast.
- Load the seller charts only when the seller opens them (dynamic import of `recharts`).
- Self-host the font (`next/font` with a local file) so builds do not depend on Google Fonts.
- Database: indexes on `orders(created_at)` and `order_items(product_id)` once a hosted Postgres is used.
- AI service: cache identical catalog look-ups per request, keep timeouts bounded (already a rule in AGENTS.md).
- Accessibility pass on the new tools (focus order, labels) and a phone-width check. Not done yet.
