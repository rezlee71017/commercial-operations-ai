import { and, eq, gte, sql } from "drizzle-orm"
import { buildActions, type ActionReport, type SaleLine } from "../core/actions"
import type { Db, Queryable } from "./client"
import { livePromotionOffers } from "./promotions"
import { loadCatalog, loadRules } from "./repo"
import { auditLog, inventory, orderItems, orders, promotions } from "./schema"

const QUIET_DAYS = 14

async function report(db: Queryable, now: Date): Promise<ActionReport> {
  const [catalog, rules, rows, decided, live] = await Promise.all([
    loadCatalog(db),
    loadRules(db),
    db.select({ productId: orderItems.productId, qty: orderItems.qty, at: orders.createdAt, synthetic: orders.isSynthetic }).from(orderItems).innerJoin(orders, eq(orders.id, orderItems.orderId)),
    db.select({ id: auditLog.entityId }).from(auditLog).where(and(eq(auditLog.entityType, "action"), gte(auditLog.at, sql`${new Date(now.getTime() - QUIET_DAYS * 86_400_000).toISOString()}::timestamp`))),
    livePromotionOffers(db, now),
  ])
  // A product that is already on promotion does not need another one.
  return buildActions(catalog, rows as SaleLine[], rules, new Set([...decided.map(d => d.id), ...live.map(o => `clearance:${o.items[0].productId}`)]))
}

export const openActions = (db: Db, now = new Date()) => report(db, now)

/** The browser only names an action. What it does is computed again here, inside one transaction. */
export async function decideAction(db: Db, id: string, decision: "approve" | "reject", now = new Date()): Promise<{ ok: true } | { ok: false; message: string }> {
  return db.transaction(async tx => {
    const action = (await report(tx, now)).actions.find(a => a.id === id)
    if (!action) return { ok: false as const, message: "This action is no longer open. Refresh the list." }
    if (decision === "approve" && action.kind === "restock") {
      await tx.update(inventory).set({ onHand: sql`${inventory.onHand} + ${action.qty!}`, updatedAt: now }).where(eq(inventory.productId, action.productId))
    }
    if (decision === "approve" && action.kind === "clearance") {
      await tx.insert(promotions).values({ id: `promo_clear_${action.productId}_${now.getTime()}`, name: action.title, productIds: [action.productId], discountPct: action.discountPct!, startsAt: now, endsAt: new Date(now.getTime() + 14 * 86_400_000), status: "approved" })
    }
    await tx.insert(auditLog).values({ actor: "demo-merchant", action: `action.${decision}`, entityType: "action", entityId: id, data: { qty: action.qty ?? null, discountPct: action.discountPct ?? null, evidence: action.evidence } })
    return { ok: true as const }
  })
}
