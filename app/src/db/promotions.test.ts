import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { maxAllowedDiscount } from "../core/actions"
import { applyOffers } from "../core/offers"
import { decideAction, openActions } from "./actions"
import { openLocal, type DbHandle } from "./client"
import { createDemoCustomerOrder } from "./customer-orders"
import { liveOffers } from "./offers"
import { createPromotion, decidePromotion } from "./promotions"
import { loadCatalog, loadRules } from "./repo"
import { seedRezleeIfEmpty } from "./seed-rezlee"

let handle: DbHandle
beforeAll(async () => { handle = openLocal(); await handle.migrate(); await seedRezleeIfEmpty(handle.db) }, 90000)
afterAll(async () => { await handle?.close() })

const day = 86_400_000

describe("promotions", () => {
  it("changes the checkout total only between approval and withdrawal", async () => {
    const db = handle.db
    const [catalog, rules] = await Promise.all([loadCatalog(db), loadRules(db)])
    const product = catalog.find(p => p.stock >= 2 && maxAllowedDiscount(p, rules) >= 5)!
    const input = { name: "Test sale", productIds: [product.id], discountPct: 5, startsAt: new Date(Date.now() - day), endsAt: new Date(Date.now() + day) }

    expect((await createPromotion(db, { ...input, discountPct: 90 })).ok).toBe(false)
    expect((await createPromotion(db, { ...input, endsAt: input.startsAt })).ok).toBe(false)
    const created = await createPromotion(db, input)
    if (!created.ok) throw new Error(created.message)
    expect(await liveOffers(db)).toEqual([])

    expect((await decidePromotion(db, created.id, "approve")).ok).toBe(true)
    expect((await decidePromotion(db, created.id, "approve")).ok).toBe(false)
    const offers = await liveOffers(db)
    expect(offers).toHaveLength(1)
    // every unit gets the discount, not just the first
    const saved = applyOffers([{ productId: product.id, qty: 2 }], offers, () => product.priceCents).savedCents
    expect(saved).toBe(Math.round(product.priceCents * 0.05) * 2)
    const order = await createDemoCustomerOrder(db, { purpose: "cart", items: [{ productId: product.id, qty: 2 }] }, "promo-checkout-0001")
    expect(order.ok && order.totalCents).toBe(product.priceCents * 2 - saved)

    expect(await liveOffers(db, new Date(Date.now() + 5 * day))).toEqual([])
    expect((await decidePromotion(db, created.id, "withdraw")).ok).toBe(true)
    expect(await liveOffers(db)).toEqual([])
  }, 60000)
})

describe("action center", () => {
  it("applies an approved action once and hides it afterwards", async () => {
    const db = handle.db
    const before = await openActions(db)
    expect(before.actions.length).toBeGreaterThan(0)
    expect(before.syntheticShare).toBeGreaterThan(0)
    for (const action of before.actions) {
      const stock = (await loadCatalog(db)).find(p => p.id === action.productId)!.stock
      expect((await decideAction(db, action.id, "approve")).ok).toBe(true)
      expect((await decideAction(db, action.id, "approve")).ok).toBe(false)
      const after = (await loadCatalog(db)).find(p => p.id === action.productId)!.stock
      expect(after).toBe(stock + (action.kind === "restock" ? action.qty! : 0))
    }
    expect((await liveOffers(db)).length).toBe(before.actions.filter(a => a.kind === "clearance").length)
    expect((await decideAction(db, "restock:nope", "reject")).ok).toBe(false)
  }, 60000)
})
