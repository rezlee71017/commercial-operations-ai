import { describe, expect, it } from "vitest"
import { stockOutlook } from "./stock-outlook"

const now = new Date("2027-01-01T12:00:00Z")
const sales = Array.from({ length: 60 }, (_, i) => ({ productId: "a", qty: 2, at: new Date(now.getTime() - i * 86_400_000) }))

describe("stock outlook", () => {
  it("turns a steady daily sale into days of cover and a reorder quantity", () => {
    const out = stockOutlook([{ id: "a", name: "A", stock: 10 }, { id: "b", name: "B", stock: 5 }], sales, now)
    expect(out.rows[0]).toMatchObject({ productId: "a", dailyUnits: 2, daysLeft: 5, reorderQty: 32 })
    expect(out.rows[1]).toMatchObject({ productId: "b", daysLeft: null, reorderQty: 0 })
  })
  it("says sold out is zero days, and survives a store with no orders", () => {
    const out = stockOutlook([{ id: "a", name: "A", stock: 0 }], [], now)
    expect(out.rows[0].daysLeft).toBe(0)
    expect(out.dataThrough).toBeNull()
  })
})
