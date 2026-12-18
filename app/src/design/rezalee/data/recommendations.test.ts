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
  it("returns explicitly recorded complementary IDs without trusting synthetic stock", () => {
    const product = products.find(item => item.complementaryWith.length > 0)!
    const matches = findComplementaryProducts(product, products)
    expect(matches.every(item => product.complementaryWith.includes(item.id) && (item.isSynthetic || item.stock > 0) && item.id !== product.id)).toBe(true)
  })
})


it("does not expose synthetic stock counts in recommendation reasons", () => {
  const product = { ...products[0], isSynthetic: true, stock: 2 }
  const reasons = buildProductReasons(product, {})
  expect(reasons.some(reason => reason.includes("2"))).toBe(false)
  expect(reasons).toContain("Availability is not verified; the server checks it when quoting.")
})
