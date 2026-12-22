# r7c v1 - Gift Finder, My Setup, plan (apply AFTER r7a_v1 and r7b_v1; it replaces needs.ts, needs.test.ts, ShoppingTools.tsx and the matrix from r7b)

New: components/store/GiftAndSetup.tsx (+ test): Gift Finder (recipient + budget -> one gift set + up to 3 single gifts) and My Setup panel.
Changed: data/needs.ts (+ giftIdeas, mySetupReport), data/persistence.ts (new key "mySetup"), Storefront.tsx (both panels on the "Build a bundle" page, owned list kept on this device), ShoppingTools.tsx ("I own this" button on product pages).
New: docs/PLAN_R7.md (two-week plan, seller ideas, hosting, GitHub cleanup, Python, images, optimisation).

Checked here: tsc clean, eslint clean, full vitest 57 files / 341 tests pass.
NOT checked: nobody clicked it in a browser; phone layout; next build; Render.
