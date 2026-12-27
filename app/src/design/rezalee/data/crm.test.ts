import { describe, expect, it } from "vitest"
import { abcClasses, segmentOf, simulatedCustomers } from "./crm"
import { sampleOrders } from "./simulate"

const now = Date.UTC(2026, 11, 27)
const products = Array.from({ length: 30 }, (_, i) => ({ id: `p${i}`, priceCents: 1000 + i * 100 }))
const orders = sampleOrders(products, now)

describe("customer segments", () => {
  it("applies the written rules", () => {
    expect(segmentOf(10, 9)).toBe("Champions")
    expect(segmentOf(60, 5)).toBe("Loyal")
    expect(segmentOf(120, 5)).toBe("At risk")
    expect(segmentOf(20, 1)).toBe("New")
    expect(segmentOf(300, 2)).toBe("Lapsed")
  })
  it("is repeatable and fills the main segments", () => {
    const rows = simulatedCustomers(orders, now)
    expect(simulatedCustomers(orders, now)).toEqual(rows)
    expect(new Set(rows.map(r => r.segment)).size).toBeGreaterThanOrEqual(5)
  })
})

describe("ABC classes", () => {
  it("covers every product and puts unsold ones in C", () => {
    const rows = abcClasses([...products.map(p => p.id), "unsold"], orders, now)
    expect(rows).toHaveLength(31)
    expect(rows.find(r => r.productId === "unsold")?.klass).toBe("C")
    expect(rows[0].klass).toBe("A")
  })
})
