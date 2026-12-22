# r7b v1 - customer decision tools (apply on top of r7a_v1)

New: app/src/design/rezalee/data/needs.ts (+ needs.test.ts): Shop by Need (7 needs), Quick Start Quiz budgets read from real catalog totals, Decision Verdict, Setup Gap Detector, Upgrade Finder, Deal-breakers, spec glossary. Deterministic, no LLM.
New: components/bundle/SetupHelpers.tsx (+ SetupHelpers.test.ts): quiz, verdict card, setup-check card, deal-breaker bar.
Changed: BundleSection.tsx (quiz on top, deal-breakers, verdict under the 3 tiers, setup check under the item list).
Changed: ShoppingTools.tsx (product detail: glossary hint next to known spec terms, "Upgrade options" section).
Changed: docs/R6_COVERAGE_MATRIX.md (status corrected to what the code and tests show).

Checked here: tsc clean, eslint clean, full vitest 56 files / 324 tests pass (31 new).
NOT checked: nobody clicked it in a browser; layout on phones; real Render deploy; next build.
Known catalog quirk found: the goal builder can price Saver above Balanced (desk) or Pro below Balanced (car). Quiz budgets and the verdict handle it; the builder itself is unchanged.
