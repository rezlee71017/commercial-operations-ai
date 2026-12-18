import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openLocal, type Db, type DbHandle } from "./client";
import { getAiHubData } from "./ai-hub";
import { seedRezleeIfEmpty } from "./seed-rezlee";
import { orderItems, orders } from "./schema";

let handle: DbHandle;
let db: Db;

beforeAll(async () => {
  handle = openLocal();
  await handle.migrate();
  db = handle.db;
  await seedRezleeIfEmpty(db);
}, 60000);

afterAll(async () => {
  await handle?.close();
});

describe("seller AI Hub aggregates", () => {
  it("derives trend, margin, inventory cover, ABC, bundles and forecast from seeded synthetic history", async () => {
    const now = new Date();
    const data = await getAiHubData(db, 30, now);
    expect(data.salesTrend).toHaveLength(30);
    expect(data.current.orderCount).toBeGreaterThan(0);
    expect(data.dataQuality.syntheticCatalog).toBe(true);
    expect(data.dataQuality.syntheticOrderCount).toBe(data.current.orderCount);
    expect(data.revenueByCategory.length).toBeGreaterThan(0);
    expect(data.inventoryHealth.length).toBeGreaterThan(0);
    expect(data.abcClassification.length).toBeGreaterThan(0);
    expect(data.bundlePerformance.orderCount).toBeGreaterThan(0);
    expect(data.forecast?.method).toContain("Estimated");
    expect(data.inventoryHealth.every(item => item.daysCover === null || Number.isFinite(item.daysCover))).toBe(true);
  });

  it("returns empty sales and no forecast when no orders exist", async () => {
    const emptyHandle = openLocal();
    await emptyHandle.migrate();
    try {
      await seedRezleeIfEmpty(emptyHandle.db);
      await emptyHandle.db.delete(orderItems);
      await emptyHandle.db.delete(orders);
      const data = await getAiHubData(emptyHandle.db, 7, new Date());
      expect(data.current.orderCount).toBe(0);
      expect(data.salesTrend).toHaveLength(7);
      expect(data.forecast).toBeNull();
      expect(data.revenueByCategory).toEqual([]);
    } finally {
      await emptyHandle.close();
    }
  });
});
