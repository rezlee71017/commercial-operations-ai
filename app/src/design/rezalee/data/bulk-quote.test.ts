import { describe, expect, it } from "vitest"
import type { MerchantProduct } from "../types"
import { bulkEstimate, marginAt, maxSafePct } from "./bulk-quote"

const product = { priceCents: 1000, costCents: 700 } as MerchantProduct
const rules = { minMarginPct: 20, maxDiscountPct: 25 }

describe("bulk pricing", () => {
  it("applies the published tier by total units", () => {
    expect(bulkEstimate([{ product, qty: 4 }])).toMatchObject({ pct: 0, totalCents: 4000, next: { pct: 4, unitsAway: 1 } })
    expect(bulkEstimate([{ product, qty: 10 }])).toMatchObject({ pct: 7, totalCents: 9300 })
  })
  it("never suggests a discount below the margin floor", () => {
    const pct = maxSafePct([{ product, qty: 10 }], rules)
    expect(pct).toBe(12)
    expect(marginAt([{ product, qty: 10 }], pct)).toBeGreaterThanOrEqual(20)
    expect(marginAt([{ product, qty: 10 }], pct + 1)).toBeLessThan(20)
  })
})
