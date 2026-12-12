import { describe, expect, it } from "vitest"
import { buildProductReasons, findComplementaryProducts } from "./recommendations"
import { products } from "./demo"

describe("catalog-grounded product recommendations", () => {
  it("builds short reasons only from product facts and stated constraints", () => {
    const product = products.find(item => item.stock > 0)!
    const reasons = buildProductReasons(product, { budgetCents: product.priceCents, preferredBrand: product.brand, matchedSpecs: Object.values(product.specs).slice(0, 1) })
    expect(reasons.length).toBeGreaterThanOrEqual(2)
    expect(reasons.length).toBeLessThanOrEqual(3)
    expect(reasons.join(" ")).toContain("budget")
  })
  it("returns only explicitly recorded, in-stock complementary IDs", () => {
    const product = products.find(item => item.complementaryWith.length > 0)!
    const matches = findComplementaryProducts(product, products)
    expect(matches.every(item => product.complementaryWith.includes(item.id) && item.stock > 0 && item.id !== product.id)).toBe(true)
  })
})
