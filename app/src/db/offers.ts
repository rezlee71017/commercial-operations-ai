import { desc, eq, inArray } from "drizzle-orm"
import { bestDiscount, findOpportunities, offerId, type MissionSignal, type SlotInfo } from "../core/opportunities"
import type { Offer } from "../core/offers"
import { createMission, planMission, SCENARIOS } from "../design/rezalee/data/mission"
import { SLOTS } from "../design/rezalee/data/taxonomy"
import type { Db, Queryable } from "./client"
import { livePromotionOffers } from "./promotions"
import { loadCatalog, loadRules } from "./repo"
import { auditLog, bundleItems, bundles, demandEvents } from "./schema"

async function stored(db: Queryable) {
  const rows = await db.select().from(bundles).where(eq(bundles.source, "demand")).orderBy(desc(bundles.createdAt), bundles.id)
  const items = rows.length ? await db.select().from(bundleItems).where(inArray(bundleItems.bundleId, rows.map(r => r.id))) : []
  return rows.map(row => ({ ...row, items: items.filter(i => i.bundleId === row.id).map(i => ({ productId: i.productId, qty: i.qty })) }))
}

/** Approved offers and running promotions that still pass today's seller rules. */
export async function liveOffers(db: Queryable, now = new Date()): Promise<Offer[]> {
  const [all, catalog, rules] = await Promise.all([stored(db), loadCatalog(db), loadRules(db)])
  const packs = all.filter(o => o.status === "approved" && bestDiscount(o.items, catalog, rules, o.discountPct)?.pct === Math.floor(o.discountPct))
    .map(o => ({ id: o.id, name: o.name, items: o.items, discountPct: o.discountPct }))
  return [...packs, ...(await livePromotionOffers(db, now))]
}

export async function missionSignals(db: Queryable): Promise<MissionSignal[]> {
  const rows = await db.select().from(demandEvents).where(eq(demandEvents.type, "mission")).orderBy(demandEvents.id).limit(5000)
  return rows.map(row => {
    const data = (row.data ?? {}) as Partial<MissionSignal>
    return { sessionId: row.sessionId ?? String(row.id), synthetic: row.isSynthetic, scenario: data.scenario ?? "custom", budgetCents: data.budgetCents, picks: data.picks ?? [], gaps: data.gaps ?? [] }
  })
}

const slotInfo = (catalog: Awaited<ReturnType<typeof loadCatalog>>, kinds: Map<string, string>): SlotInfo[] =>
  SLOTS.map(s => ({ id: s.id, label: s.label, productIds: catalog.filter(p => s.kinds.includes(kinds.get(p.id) ?? "")).map(p => p.id) }))

export async function sellerDemand(db: Db, kinds: Map<string, string>) {
  const [signals, catalog, rules, offers] = await Promise.all([missionSignals(db), loadCatalog(db), loadRules(db), stored(db)])
  const latest = [...new Map(signals.map(s => [s.sessionId, s])).values()]
  return {
    shoppers: latest.length,
    sampleShoppers: latest.filter(s => s.synthetic).length,
    opportunities: findOpportunities(signals, slotInfo(catalog, kinds), catalog, rules, new Set(offers.map(o => o.id))),
    offers: offers.map(o => ({ id: o.id, name: o.name, status: o.status, items: o.items, discountPct: o.discountPct, totalCents: o.totalCents })),
  }
}

export type OfferDecision = { action: "approve" | "reject" | "withdraw"; name: string; items: Array<{ productId: string; qty: number }>; discountPct: number }

/** The only way an offer reaches shoppers: a person decides, and the rules are checked again here. */
export async function decideOffer(db: Db, input: OfferDecision): Promise<{ ok: true } | { ok: false; message: string }> {
  return db.transaction(async tx => {
    const id = offerId(input.items)
    if (input.action === "withdraw") {
      await tx.update(bundles).set({ status: "rejected" }).where(eq(bundles.id, id))
    } else {
      const [catalog, rules] = await Promise.all([loadCatalog(tx), loadRules(tx)])
      const checked = bestDiscount(input.items, catalog, rules, input.discountPct)
      if (input.action === "approve" && checked?.pct !== Math.floor(input.discountPct)) {
        return { ok: false as const, message: `Seller rules allow at most ${checked?.pct ?? 0}% on this offer.` }
      }
      const subtotal = input.items.reduce((sum, i) => sum + (catalog.find(p => p.id === i.productId)?.priceCents ?? 0) * i.qty, 0)
      if (!subtotal || input.items.some(i => !catalog.some(p => p.id === i.productId))) return { ok: false as const, message: "Unknown product in this offer." }
      const values = { name: input.name, status: input.action === "approve" ? "approved" : "rejected", discountPct: Math.floor(input.discountPct), subtotalCents: subtotal, totalCents: Math.round(subtotal * (100 - Math.floor(input.discountPct)) / 100) }
      await tx.insert(bundles).values({ id, source: "demand", isSynthetic: false, ...values }).onConflictDoUpdate({ target: bundles.id, set: values })
      await tx.delete(bundleItems).where(eq(bundleItems.bundleId, id))
      await tx.insert(bundleItems).values(input.items.map(i => ({ bundleId: id, productId: i.productId, qty: i.qty, unitPriceCents: catalog.find(p => p.id === i.productId)!.priceCents })))
    }
    await tx.insert(auditLog).values({ actor: "demo-merchant", action: `offer.${input.action}`, entityType: "bundle", entityId: id, data: { discountPct: input.discountPct, items: input.items } })
    return { ok: true as const }
  })
}

/** Clearly labelled sample shoppers so the loop can be shown before real visitors exist. */
export async function addSampleSignals(db: Db, products: Parameters<typeof planMission>[1]) {
  const goals: Array<[string, number]> = [["desk", 25000], ["desk", 60000], ["desk", 18000], ["calls", 22000], ["calls", 45000], ["travel", 26000], ["travel", 15000], ["gaming", 40000], ["creator", 30000], ["desk", 32000]]
  const run = Date.now().toString(36)
  const rows = goals.flatMap(([scenario, budgetCents], index) => {
    const title = SCENARIOS.find(s => s.id === scenario)!.title
    const mission = createMission({ goal: title, scenario, budgetCents })
    if (!mission) return []
    const plan = planMission(mission, products)
    return [{ type: "mission", sessionId: `sample-${run}-${index}`, isSynthetic: true, data: { scenario, budgetCents, picks: plan.lines.map(l => ({ slot: l.slot, productId: l.product.id })), gaps: plan.missing.map(m => ({ slot: m.slot, reason: m.reason.includes("stock") ? "stock" : "budget" })) } }]
  })
  await db.insert(demandEvents).values(rows)
  return rows.length
}
