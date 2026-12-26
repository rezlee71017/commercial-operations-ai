import { count } from "drizzle-orm";
import { defaultRules } from "../data/seed-data";
import { rezleeCategories, rezleeProducts } from "../data/rezlee-catalog";
import type { Db } from "./client";
import { categories, inventory, orderItems, orders, policies, productCompat, products } from "./schema";

// Small deterministic random generator: the demo history is the same on every machine.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HISTORY_DAYS = 90;
const DISCOUNTS = [0, 0, 0, 5, 10];

// Synthetic order history so the merchant charts have something real to compute from.
// Every row is labeled is_synthetic = true and source = "synthetic-history".
export function buildSyntheticHistory(now = new Date()) {
  const rand = mulberry32(20261130);
  const pick = <T>(list: T[]): T => list[Math.floor(rand() * list.length)];
  const byId = new Map(rezleeProducts.map((p) => [p.id, p]));
  const sellable = rezleeProducts.filter((p) => p.stock > 0);
  const orderRows: (typeof orders.$inferInsert)[] = [];
  const itemRows: (typeof orderItems.$inferInsert)[] = [];

  for (let d = HISTORY_DAYS - 1; d >= 0; d--) {
    const day = new Date(now.getTime() - d * 86_400_000);
    const perDay = 1 + Math.floor(rand() * 5);
    for (let i = 0; i < perDay; i++) {
      const at = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 8 + Math.floor(rand() * 12), Math.floor(rand() * 60)));
      const id = `SYN-${at.toISOString().slice(0, 10).replace(/-/g, "")}-${i + 1}`;
      const discountPct = pick(DISCOUNTS);
      const lines = new Map<string, number>();
      const kinds = 1 + Math.floor(rand() * 3);
      for (let k = 0; k < kinds; k++) lines.set(pick(sellable).id, 1 + Math.floor(rand() * 2));

      let subtotalCents = 0;
      let totalCents = 0;
      for (const [productId, qty] of lines) {
        const p = byId.get(productId)!;
        const unitPriceCents = Math.round(p.priceCents * (1 - discountPct / 100));
        subtotalCents += p.priceCents * qty;
        totalCents += unitPriceCents * qty;
        itemRows.push({ orderId: id, productId, qty, unitPriceCents, unitCostCents: p.costCents });
      }
      orderRows.push({
        id,
        status: "executed",
        subtotalCents,
        totalCents,
        discountPct,
        createdAt: at > now ? now : at,
        isSynthetic: true,
        source: "synthetic-history",
      });
    }
  }
  return { orderRows, itemRows };
}

const productRow = (p: (typeof rezleeProducts)[number], i: number) => ({
  id: p.id, name: p.name, categoryId: p.category, priceCents: p.priceCents, costCents: p.costCents, sortOrder: i,
  isSynthetic: true, source: "synthetic-demo", brand: p.brand, kind: p.kind, imageUrl: p.imageUrl,
  specs: p.specs, strengths: p.strengths, limitation: p.limitation,
});

// Adds products that joined the catalog after this database was created. Existing rows are never changed.
export async function addNewCatalogProducts(db: Db): Promise<number> {
  const existing = new Set((await db.select({ id: products.id }).from(products)).map((r) => r.id));
  if (!existing.has("a1")) return 0;
  const missing = rezleeProducts.filter((p) => !existing.has(p.id));
  if (!missing.length) return 0;
  await db.transaction(async (tx) => {
    await tx.insert(categories).values(rezleeCategories.map((name) => ({ id: name, name }))).onConflictDoNothing();
    await tx.insert(products).values(missing.map((p) => productRow(p, rezleeProducts.indexOf(p))));
    await tx.insert(inventory).values(missing.map((p) => ({ productId: p.id, onHand: p.stock })));
  });
  return missing.length;
}

// Fills an empty database with the Rezalee catalog (the one the storefront shows). Safe to call many times.
export async function seedRezleeIfEmpty(db: Db): Promise<boolean> {
  const [row] = await db.select({ n: count() }).from(products);
  if (Number(row.n) > 0) {
    await addNewCatalogProducts(db);
    return false;
  }

  const { orderRows, itemRows } = buildSyntheticHistory();
  await db.transaction(async (tx) => {
    await tx.insert(categories).values(rezleeCategories.map((name) => ({ id: name, name })));
    await tx.insert(products).values(rezleeProducts.map(productRow));
    await tx.insert(inventory).values(rezleeProducts.map((p) => ({ productId: p.id, onHand: p.stock })));
    const compat = rezleeProducts.flatMap((p) =>
      [...new Set(p.compatibleWith)].map((c) => ({ productId: p.id, compatibleWithId: c })),
    );
    if (compat.length > 0) await tx.insert(productCompat).values(compat);
    await tx.insert(policies).values({ key: "rules", value: defaultRules });
    await tx.insert(orders).values(orderRows);
    await tx.insert(orderItems).values(itemRows);
  });
  return true;
}