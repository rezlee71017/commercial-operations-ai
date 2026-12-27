import { eq, ne } from "drizzle-orm";
import { z } from "zod";
import type { Product, Rules } from "../core/types";
import type { Queryable } from "./client";
import { auditLog, categories, inventory, policies, productCompat, products } from "./schema";

// The database is the source of truth. These functions turn rows into the plain
// objects the business logic works with.

export async function loadCatalog(db: Queryable): Promise<Product[]> {
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      category: products.categoryId,
      priceCents: products.priceCents,
      costCents: products.costCents,
      isSynthetic: products.isSynthetic,
      brand: products.brand,
      kind: products.kind,
      imageUrl: products.imageUrl,
      specs: products.specs,
      strengths: products.strengths,
      limitation: products.limitation,
      stock: inventory.onHand,
    })
    .from(products)
    .innerJoin(inventory, eq(inventory.productId, products.id))
    .where(ne(products.source, "retired"))
    .orderBy(products.sortOrder);

  const compatRows = await db.select().from(productCompat);
  const compat = new Map<string, string[]>();
  for (const c of compatRows) {
    compat.set(c.productId, [...(compat.get(c.productId) ?? []), c.compatibleWithId]);
  }

  // Empty storefront fields are left out, so the original test catalog keeps its original shape.
  return rows.map(({ brand, kind, imageUrl, specs, strengths, limitation, ...base }) => {
    const list = compat.get(base.id);
    return {
      ...base,
      ...(brand ? { brand } : {}),
      ...(kind ? { kind } : {}),
      ...(imageUrl ? { imageUrl } : {}),
      ...(Object.keys(specs).length > 0 ? { specs } : {}),
      ...(strengths.length > 0 ? { strengths } : {}),
      ...(limitation ? { limitation } : {}),
      ...(list && list.length > 0 ? { compatibleWith: list } : {}),
    };
  });
}

const BundleDiscountTierSchema = z.object({
  id: z.string().min(1).max(64),
  minItemCount: z.number().int().min(2).max(20),
  minCategoryCount: z.number().int().min(1).max(20),
  discountPct: z.number().min(0).max(90),
}).strict();
const RulesSchema = z.object({
  minMarginPct: z.number(),
  maxDiscountPct: z.number(),
  bundleDiscountTiers: z.array(BundleDiscountTierSchema).max(20).optional(),
}).strict();

export async function loadRules(db: Queryable): Promise<Rules> {
  const [row] = await db.select().from(policies).where(eq(policies.key, "rules"));
  if (!row) throw new Error("No business rules found in the database (policies.rules)");
  return RulesSchema.parse(row.value);
}

export async function loadCategories(db: Queryable): Promise<{ id: string; name: string }[]> {
  return db.select({ id: categories.id, name: categories.name }).from(categories).orderBy(categories.name);
}

// Limits for the business rules an operator may set (validated again on the server).
export const RulesInput = z.object({
  minMarginPct: z.number().min(0).max(95),
  maxDiscountPct: z.number().min(0).max(90),
  bundleDiscountTiers: z.array(BundleDiscountTierSchema).max(20).optional(),
}).strict();

// Changes the rules and records who changed what in the audit log.
export async function saveRules(db: Queryable, rules: Rules, actor = "operator"): Promise<Rules> {
  const before = await loadRules(db);
  const next = { ...before, ...rules };
  await db.update(policies).set({ value: next, updatedAt: new Date() }).where(eq(policies.key, "rules"));
  await db.insert(auditLog).values({
    actor,
    action: "rules.updated",
    entityType: "policy",
    entityId: "rules",
    data: { before, after: next },
  });
  return next;
}

// Operator edit of one product's price and stock. Limits are validated again on the server.
export const ProductEditInput = z.object({
  priceCents: z.number().int().min(500).max(250000),
  stock: z.number().int().min(0).max(999),
});

// Returns null when the product does not exist. Writes before/after to the audit log.
export async function updateProductPriceStock(
  db: Queryable,
  id: string,
  input: z.infer<typeof ProductEditInput>,
  actor = "operator",
): Promise<z.infer<typeof ProductEditInput> | null> {
  const [before] = await db
    .select({ priceCents: products.priceCents, stock: inventory.onHand })
    .from(products)
    .innerJoin(inventory, eq(inventory.productId, products.id))
    .where(eq(products.id, id));
  if (!before) return null;
  await db.update(products).set({ priceCents: input.priceCents }).where(eq(products.id, id));
  await db.update(inventory).set({ onHand: input.stock, updatedAt: new Date() }).where(eq(inventory.productId, id));
  await db.insert(auditLog).values({
    actor,
    action: "product.updated",
    entityType: "product",
    entityId: id,
    data: { before, after: input },
  });
  return input;
}