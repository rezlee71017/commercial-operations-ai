import { describe, expect, it } from "vitest"
import { createCustomerPreviewOrder, readLocalList, writeLocalList, type LocalStorageLike } from "./local-commerce"

class MemoryStorage implements LocalStorageLike {
  private values = new Map<string, string>()
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) { this.values.set(key, value) }
}

describe("local commerce records", () => {
  it("round-trips versioned local records", () => {
    const storage = new MemoryStorage()
    const records = [{ id: "quote-1", status: "submitted" }]
    expect(writeLocalList("quote-requests", records, storage)).toBe(true)
    expect(readLocalList("quote-requests", storage)).toEqual(records)
  })
  it("ignores malformed or unsupported storage envelopes", () => {
    const storage = new MemoryStorage()
    storage.setItem("rezalee.data.v1.test", JSON.stringify({ version: 2, items: [1] }))
    expect(readLocalList("test", storage)).toEqual([])
  })
  it("validates simulated checkout records and marks them as previews", () => {
    const order = createCustomerPreviewOrder({ id: "demo-1", createdAt: "2026-12-15T00:00:00.000Z", totalCents: 5000, discountPct: 0, items: [{ productId: "a1", name: "QuietForm H1", qty: 1, unitPriceCents: 5000 }] })
    expect(order.isPreview).toBe(true)
    expect(order.status).toBe("preview_confirmed")
    expect(() => createCustomerPreviewOrder({ ...order, items: [{ productId: "a1", name: "x", qty: 0, unitPriceCents: 5000 }]})).toThrow()
  })
})
