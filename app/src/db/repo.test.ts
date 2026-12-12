import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openLocal, type Db, type DbHandle } from "./client";
import { loadRules, saveRules } from "./repo";
import { seedIfEmpty } from "./seed";

let handle: DbHandle;
let db: Db;

beforeAll(async () => {
  handle = openLocal();
  await handle.migrate();
  db = handle.db;
  await seedIfEmpty(db);
}, 60000);

afterAll(async () => {
  await handle?.close();
});

describe("seller bundle rule persistence", () => {
  it("stores optional bundle tiers in the existing JSON policy without a migration", async () => {
    const configured = await saveRules(db, {
      minMarginPct: 20,
      maxDiscountPct: 12,
      bundleDiscountTiers: [{ id: "mix-two", minItemCount: 2, minCategoryCount: 2, discountPct: 8 }],
    });
    expect(configured.bundleDiscountTiers).toEqual([{ id: "mix-two", minItemCount: 2, minCategoryCount: 2, discountPct: 8 }]);
    const updated = await saveRules(db, { minMarginPct: 25, maxDiscountPct: 10 });
    expect(updated.bundleDiscountTiers).toEqual(configured.bundleDiscountTiers);
    expect(await loadRules(db)).toEqual(updated);
  });
});
