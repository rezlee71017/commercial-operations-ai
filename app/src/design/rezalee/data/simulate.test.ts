import { describe, expect, it } from "vitest"
import { sampleOrders, simulateOffer } from "./simulate"

describe("demo simulation", () => {
  it("repeats exactly and keeps the funnel ordered", () => {
    const a = simulateOffer("offer-1", 10000, 7000, 10)
    expect(simulateOffer("offer-1", 10000, 7000, 10)).toEqual(a)
    expect(a.views).toBeGreaterThan(a.clicks)
    expect(a.clicks).toBeGreaterThan(a.orders)
    expect(a.profitCents).toBe(a.orders * 3000)
  })
  it("covers two years and marks every order synthetic", () => {
    const now = Date.UTC(2026, 11, 26)
    const rows = sampleOrders([{ id: "a", priceCents: 500 }], now)
    expect(rows.every(r => r.isSynthetic && Date.parse(r.createdAt) <= now)).toBe(true)
    expect(rows.some(r => now - Date.parse(r.createdAt) > 700 * 86_400_000)).toBe(true)
  })
})
