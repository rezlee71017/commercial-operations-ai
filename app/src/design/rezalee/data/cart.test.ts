import { describe, expect, it } from "vitest"
import { applyCartQuote, CartOperationGate, cartUpdateState , clearCheckoutFeedback } from "./cart"

const quote = (qty: number, stock = 5) => ({
  items: [{ product: { id: "p1", stock }, qty, unitPriceCents: 2500 }],
  missingProductIds: [],
  policy: { status: "demo" as const },
})

describe("cart quote reducer", () => {
  it("caps additions at catalog stock using the latest cart snapshot", () => {
    const first = applyCartQuote([], quote(3))
    expect(first).toMatchObject({ ok: true, lines: [{ productId: "p1", qty: 3 }] })
    if (!first.ok) return
    const second = applyCartQuote(first.lines, quote(3))
    expect(second).toEqual({ ok: false, lines: first.lines, reason: "insufficient_stock" })
  })

  it("rejects quotes without server or synthetic-demo policy validation", () => {
    const result = applyCartQuote([], { ...quote(1), policy: { status: "unavailable" } })
    expect(result).toMatchObject({ ok: false, reason: "policy_blocked", lines: [] })
  })

  it("rejects missing products and invalid quantities without mutating the cart", () => {
    const current = [{ productId: "p1", qty: 1, unitPriceCents: 2500 }]
    expect(applyCartQuote(current, { ...quote(1), missingProductIds: ["p2"] })).toMatchObject({ ok: false, reason: "missing_product", lines: current })
    expect(applyCartQuote(current, quote(0))).toMatchObject({ ok: false, reason: "invalid_quantity", lines: current })
  })

  it("deduplicates the same in-flight cart action and allows a later deliberate retry", () => {
    const gate = new CartOperationGate()
    expect(gate.begin("p1:1")).toBe(true)
    expect(gate.begin("p1:1")).toBe(false)
    gate.finish("p1:1")
    expect(gate.begin("p1:1")).toBe(true)
  })
  it("invalidates stale checkout messages and idempotency keys after cart mutations", () => {
    expect(clearCheckoutFeedback()).toEqual({ idempotencyKey: null, message: "", error: "" })
  })

})


describe("cart change messaging", () => {
  it("clears a previous checkout success message whenever cart contents change", () => {
    const next = cartUpdateState([{ productId: "p2", qty: 1, unitPriceCents: 3200 }])
    expect(next).toEqual({ cart: [{ productId: "p2", qty: 1, unitPriceCents: 3200 }], checkoutMessage: "" })
  })
})
