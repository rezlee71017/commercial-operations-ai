import { describe, expect, it } from "vitest"
import { promotionResults, segmentCandidates } from "./campaigns"

const product = (id: string, extra = {}) => ({ id, name: id, category: "Audio", priceCents: 10000, costCents: 6000, stock: 5, isSynthetic: true, ...extra })

describe("segment campaigns", () => {
  const catalog = [product("phone"), product("case", { compatibleWith: ["phone"] }), product("thin", { costCents: 9500 }), product("gone", { stock: 0 })]
  const members: Array<{ bought: Record<string, number> }> = [{ bought: { phone: 1, thin: 1, gone: 1 } }, { bought: { phone: 2 } }]
  const rules = { minMarginPct: 25, maxDiscountPct: 30 }

  it("offers bought products and fitting accessories that pass the margin rule", () => {
    expect(segmentCandidates(members, catalog, rules, 10).map(c => c.productId)).toEqual(["case", "phone"])
    expect(segmentCandidates(members, catalog, rules, 30)).toEqual([])
  })

  it("compares the promotion window with the same time before it", () => {
    const at = (d: number) => new Date(Date.UTC(2026, 0, d))
    const sale = (orderId: string, day: number, qty: number) => ({ orderId, productId: "phone", qty, at: at(day) })
    const promo = { id: "p", productIds: ["phone"], status: "approved", startsAt: at(10), endsAt: at(20) }
    const result = promotionResults([promo, { ...promo, id: "q", status: "pending" }], [sale("a", 5, 1), sale("b", 12, 3), sale("c", 14, 2), sale("d", 25, 9)], at(30))
    expect(result).toEqual([{ id: "p", days: 10, units: 5, unitsBefore: 1, orders: 2, ordersBefore: 1 }])
  })
})
