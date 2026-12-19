import { describe, expect, it } from "vitest"
import { cardsFromCatalog, guardEnglishAnswer, quoteBundle } from "./assistant-cards"
import type { Rules } from "./types"

const rules: Rules = {
  maxDiscountPct: 10,
  minMarginPct: 5,
  bundleDiscountTiers: [{ id: "tier-2", minItemCount: 2, minCategoryCount: 1, discountPct: 5 }],
}

describe("assistant cards", () => {
  it("keeps English answers and replaces non-English script", () => {
    expect(guardEnglishAnswer("A charger is $39.00.")).toBe("A charger is $39.00.")
    expect(guardEnglishAnswer("سلام")).toMatch(/English/)
  })

  it("builds cards only from real catalog rows", () => {
    const cards = cardsFromCatalog(["missing", "mouse"], [
      { id: "mouse", name: "Wireless Mouse", priceCents: 2500, stock: 12 },
    ])
    expect(cards).toEqual([{ id: "mouse", name: "Wireless Mouse", priceCents: 2500, stock: 12, inStock: true }])
  })

  it("validates a bundle through seller rules and does not invent a discount for one item", () => {
    const cards = [
      { id: "a", name: "A", priceCents: 1000, stock: 2, inStock: true },
      { id: "b", name: "B", priceCents: 1000, stock: 2, inStock: true },
    ]
    expect(quoteBundle([cards[0]], rules)).toBeNull()
    const quote = quoteBundle(cards, rules)
    expect(quote?.sellerDiscount.source).toBe("seller_rules")
    expect(quote?.items.every(item => item.unitPriceCents === 1000)).toBe(true)
  })
})
