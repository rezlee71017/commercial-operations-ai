import { desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./client";
import { demandEvents, orderItems, orders, products } from "./schema";

export const DemandInput = z.object({
  type: z.enum(["view", "search", "no_result", "add_to_cart", "compare", "bundle", "checkout", "ai_query", "mission"]),
  data: z.object({
    scenario: z.string().max(30),
    budgetCents: z.number().int().positive().max(100_000_000).optional(),
    picks: z.array(z.object({ slot: z.string().max(30), productId: z.string().max(40) }).strict()).max(10),
    gaps: z.array(z.object({ slot: z.string().max(30), reason: z.enum(["budget", "stock"]) }).strict()).max(10),
  }).strict().optional(),
  productId: z.string().max(40).optional(),
  query: z.string().max(200).optional(),
  sessionId: z.string().max(60),
}).strict();

// Free text can contain personal data: mask e-mail addresses and long numbers before storing.
export const redact = (s: string) => s.replace(/\S+@\S+/g, "[email]").replace(/\d[\d\s-]{6,}\d/g, "[number]").trim().toLowerCase();

export async function recordDemand(db: Db, e: z.infer<typeof DemandInput>) {
  const known = e.productId ? await db.select({ id: products.id }).from(products).where(eq(products.id, e.productId)) : [];
  await db.insert(demandEvents).values({ type: e.type, sessionId: e.sessionId, productId: known[0]?.id ?? null, query: e.query ? redact(e.query) : null, data: e.data ?? null });
}

export async function demandSummary(db: Db) {
  const rows = await db.select().from(demandEvents).orderBy(desc(demandEvents.id)).limit(5000);
  const top = (keys: (string | null)[]) => {
    const n = new Map<string, number>();
    for (const k of keys) if (k) n.set(k, (n.get(k) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([key, count]) => ({ key, count }));
  };
  const viewed = top(rows.filter((r) => r.type === "view" || r.type === "compare").map((r) => r.productId));
  const names = viewed.length ? await db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, viewed.map((v) => v.key))) : [];
  return {
    total: rows.length,
    searches: top(rows.filter((r) => r.type === "search" || r.type === "ai_query").map((r) => r.query)),
    missed: top(rows.filter((r) => r.type === "no_result").map((r) => r.query)),
    viewed: viewed.map((v) => ({ ...v, name: names.find((p) => p.id === v.key)?.name ?? v.key })),
  };
}

export async function loadBaskets(db: Db) {
  const rows = await db.select({ order: orderItems.orderId, product: orderItems.productId, synthetic: sql<boolean>`${orders.isSynthetic}` })
    .from(orderItems).innerJoin(orders, eq(orders.id, orderItems.orderId)).orderBy(orders.createdAt, orders.id);
  const by = new Map<string, { items: string[]; synthetic: boolean }>();
  for (const r of rows) {
    const b = by.get(r.order) ?? { items: [], synthetic: r.synthetic };
    if (!b.items.includes(r.product)) b.items.push(r.product);
    by.set(r.order, b);
  }
  return [...by.values()];
}
