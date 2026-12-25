import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { applyOffers } from "../core/offers"
import { products } from "../design/rezalee/data/demo"
import { openLocal, type DbHandle } from "./client"
import { createDemoCustomerOrder } from "./customer-orders"
import { addSampleSignals, decideOffer, liveOffers, sellerDemand } from "./offers"
import { seedRezleeIfEmpty } from "./seed-rezlee"

let handle: DbHandle
const kinds = new Map(products.map(p => [p.id, p.kind]))
beforeAll(async () => { handle = openLocal(); await handle.migrate(); await seedRezleeIfEmpty(handle.db) }, 90000)
afterAll(async () => { await handle?.close() })

describe("demand to offer to shopper", () => {
  it("runs the whole loop and discounts the order only after approval", async () => {
    const db = handle.db
    expect((await sellerDemand(db, kinds)).opportunities).toEqual([])
    await addSampleSignals(db, products)
    const demand = await sellerDemand(db, kinds)
    expect(demand.sampleShoppers).toBe(demand.shoppers)
    const offer = demand.opportunities.find(o => o.items.length === 2)!
    expect(offer.discountPct).toBeGreaterThan(0)
    expect(await liveOffers(db)).toEqual([])

    const tooMuch = await decideOffer(db, { action: "approve", name: offer.title, items: offer.items, discountPct: 80 })
    expect(tooMuch.ok).toBe(false)
    expect((await decideOffer(db, { action: "approve", name: offer.title, items: offer.items, discountPct: offer.discountPct })).ok).toBe(true)
    expect(await liveOffers(db)).toHaveLength(1)
    expect((await sellerDemand(db, kinds)).opportunities.some(o => o.id === offer.id)).toBe(false)

    const order = await createDemoCustomerOrder(db, { purpose: "cart", items: offer.items }, "offer-checkout-0001")
    expect(order.ok && order.totalCents).toBe(offer.totalCents)

    await decideOffer(db, { action: "withdraw", name: offer.title, items: offer.items, discountPct: offer.discountPct })
    expect(await liveOffers(db)).toEqual([])
  }, 60000)

  it("discounts each unit only once", () => {
    const offers = [{ id: "a", name: "A", discountPct: 10, items: [{ productId: "x", qty: 1 }, { productId: "y", qty: 1 }] }, { id: "b", name: "B", discountPct: 5, items: [{ productId: "x", qty: 1 }] }]
    expect(applyOffers([{ productId: "x", qty: 1 }, { productId: "y", qty: 1 }], offers, () => 1000).savedCents).toBe(200)
  })
})
