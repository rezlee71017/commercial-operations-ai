import { describe, expect, it } from "vitest";
import { toPublicProduct } from "../core/public";
import { rezleeProducts } from "../data/rezlee-catalog";
import { createDb } from "./client";
import { loadCatalog, loadCategories } from "./repo";
import { addNewCatalogProducts, seedRezleeIfEmpty } from "./seed-rezlee";
import { orders } from "./schema";

describe("Rezalee catalog seed", () => {
  it("loads the catalog, compatibility links and labeled synthetic order history", async () => {
    const db = await createDb();
    expect(await seedRezleeIfEmpty(db)).toBe(true);
    expect(await seedRezleeIfEmpty(db)).toBe(false);
    expect(await addNewCatalogProducts(db)).toBe(0);

    const catalog = await loadCatalog(db);
    expect(catalog).toHaveLength(180);
    expect(catalog).toHaveLength(rezleeProducts.length);
    expect(await loadCategories(db)).toHaveLength(13);
    expect(catalog.every((p) => p.imageUrl?.startsWith("https://") || p.imageUrl?.startsWith("/products/"))).toBe(true);
    expect(catalog.every((p) => p.isSynthetic)).toBe(true);
    expect(catalog.some((p) => (p.compatibleWith ?? []).length > 0)).toBe(true);
    expect("costCents" in toPublicProduct(catalog[0])).toBe(false);

    const all = await db.select().from(orders);
    expect(all.length).toBeGreaterThan(100);
    expect(all.every((o) => o.isSynthetic && o.runId === null)).toBe(true);
  }, 30_000);
});