import { randomUUID } from "node:crypto"
import { and, desc, eq, gte, lte, sql } from "drizzle-orm"
import { maxAllowedDiscount } from "../core/actions"
import type { Offer } from "../core/offers"
import type { Product, Rules } from "../core/types"
import type { Db, Queryable } from "./client"
import { loadCatalog, loadRules } from "./repo"
import { auditLog, orderItems, orders, promotions } from "./schema"

export type PromotionInput = { name: string; productIds: string[]; discountPct: number; startsAt: Date; endsAt: Date }
export type Result = { ok: true; id: string } | { ok: false; message: string }

/** Why the rules refuse this discount, or null when every product passes. */
export function promotionProblem(input: Pick<PromotionInput, "productIds" | "discountPct">, catalog: Product[], rules: Rules): string | null {
  for (const id of input.productIds) {
    const product = catalog.find(p => p.id === id)
    if (!product) return `Unknown product: ${id}.`
    const allowed = maxAllowedDiscount(product, rules)
    if (input.discountPct > allowed) return `${product.name} allows at most ${allowed}% (margin rule ${rules.minMarginPct}%, cap ${rules.maxDiscountPct}%).`
  }
  return null
}

export async function listPromotions(db: Queryable) {
  return db.select().from(promotions).orderBy(desc(promotions.createdAt), promotions.id).limit(100)
}

/** Order lines used to report what happened while a promotion ran. */
export async function promotionSales(db: Queryable) {
  return db.select({ orderId: orders.id, productId: orderItems.productId, qty: orderItems.qty, at: orders.createdAt }).from(orderItems).innerJoin(orders, eq(orders.id, orderItems.orderId))
}

export async function createPromotion(db: Db, input: PromotionInput): Promise<Result> {
  return db.transaction(async tx => {
    if (input.endsAt <= input.startsAt) return { ok: false, message: "The end date must be after the start date." }
    const [catalog, rules] = await Promise.all([loadCatalog(tx), loadRules(tx)])
    const problem = promotionProblem(input, catalog, rules)
    if (problem) return { ok: false, message: problem }
    const id = `promo_${randomUUID().slice(0, 12)}`
    await tx.insert(promotions).values({ id, ...input, productIds: [...new Set(input.productIds)] })
    await tx.insert(auditLog).values({ actor: "demo-merchant", action: "promotion.create", entityType: "promotion", entityId: id, data: { ...input } })
    return { ok: true, id }
  })
}

const NEXT = { approve: ["pending", "approved"], reject: ["pending", "rejected"], withdraw: ["approved", "withdrawn"] } as const

export async function decidePromotion(db: Db, id: string, decision: keyof typeof NEXT): Promise<Result> {
  return db.transaction(async tx => {
    const [row] = await tx.select().from(promotions).where(eq(promotions.id, id)).for("update")
    const [from, to] = NEXT[decision]
    if (!row) return { ok: false, message: "Promotion not found." }
    if (row.status !== from) return { ok: false, message: `This promotion is ${row.status}.` }
    if (decision === "approve") {
      // Prices or rules may have changed since it was written.
      const [catalog, rules] = await Promise.all([loadCatalog(tx), loadRules(tx)])
      const problem = promotionProblem(row, catalog, rules)
      if (problem) return { ok: false, message: problem }
    }
    await tx.update(promotions).set({ status: to }).where(eq(promotions.id, id))
    await tx.insert(auditLog).values({ actor: "demo-merchant", action: `promotion.${decision}`, entityType: "promotion", entityId: id, data: { discountPct: row.discountPct } })
    return { ok: true, id }
  })
}

/** Approved promotions running now, one offer per product, still checked against today's rules. */
export async function livePromotionOffers(db: Queryable, now = new Date()): Promise<Offer[]> {
  const rows = await db.select().from(promotions)
    .where(and(eq(promotions.status, "approved"), lte(promotions.startsAt, sql`${now.toISOString()}::timestamp`), gte(promotions.endsAt, sql`${now.toISOString()}::timestamp`)))
    .orderBy(promotions.id)
  if (!rows.length) return []
  const [catalog, rules] = await Promise.all([loadCatalog(db), loadRules(db)])
  return rows.flatMap(row => row.productIds
    .filter(productId => !promotionProblem({ productIds: [productId], discountPct: row.discountPct }, catalog, rules))
    .map(productId => ({ id: `${row.id}:${productId}`, name: row.name, items: [{ productId, qty: 1 }], discountPct: row.discountPct, repeat: true })))
}
