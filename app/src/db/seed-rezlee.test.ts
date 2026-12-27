import { eq } from "drizzle-orm";
import { inventory, products } from "./schema";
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
    expect(catalog).toHaveLength(222);
    expect(catalog).toHaveLength(rezleeProducts.length);
    expect(await loadCategories(db)).toHaveLength(15);
    expect(catalog.every((p) => p.imageUrl?.startsWith("https://") || p.imageUrl?.startsWith("/products/"))).toBe(true);
    expect(catalog.every((p) => p.isSynthetic)).toBe(true);
    expect(catalog.some((p) => (p.compatibleWith ?? []).length > 0)).toBe(true);
    expect("costCents" in toPublicProduct(catalog[0])).toBe(false);

    const all = await db.select().from(orders);
    expect(all.length).toBeGreaterThan(100);
    expect(all.every((o) => o.isSynthetic && o.runId === null)).toBe(true);
  }, 30_000);
});

it("brings an older database up to the fixed list without touching seller stock", async () => {
  const db = await createDb();
  await seedRezleeIfEmpty(db);
  await db.update(products).set({ name: "Old name" }).where(eq(products.id, "ph1"));
  await db.insert(products).values({ id: "old1", name: "Removed item", categoryId: "Phones", priceCents: 100, costCents: 50 });
  await db.insert(inventory).values({ productId: "old1", onHand: 1 });
  await seedRezleeIfEmpty(db);
  const catalog = await loadCatalog(db);
  expect(catalog).toHaveLength(222);
  expect(catalog.find((p) => p.id === "ph1")!.name).not.toBe("Old name");
});

