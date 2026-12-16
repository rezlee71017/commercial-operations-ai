import { beforeEach, describe, expect, it, vi } from "vitest"
import { deriveDynamicProductClaims, getCatalogSource, getProducts, getBundleQuote, mapApiProducts, resetCatalogCache } from "./api"
import { products } from "./demo"

const costs = new Map(products.map(p => [p.id, p.costCents]))

// What GET /api/products returns: no cost, and compatibleWith omitted when empty.
const publicRows = () =>
  products.map(p => {
    const row: Record<string, unknown> = { ...p }
    delete row.costCents
    delete row.complementaryWith
    delete row.compatibility
    if (p.compatibleWith.length === 0) delete row.compatibleWith
    return row
  })

describe("catalog API mapping", () => {
  beforeEach(() => resetCatalogCache())

  it("maps the public API shape back to the UI product shape", () => {
    const mapped = mapApiProducts({ products: publicRows(), categories: [] }, costs)
    expect(mapped).toHaveLength(products.length)
    expect(mapped?.find(product => product.id === "a1")?.strengths).not.toContain("Within a $150 budget")
    const unavailable = mapped?.find(product => product.stock === 0)
    // Seeded (synthetic) stock must never become an availability claim.
    expect(unavailable?.limitation).not.toMatch(/out of stock/i)
  })

  it("rejects unexpected payloads so the caller can fall back", () => {
    expect(mapApiProducts(null, costs)).toBeNull()
    expect(mapApiProducts({ products: [] }, costs)).toBeNull()
    expect(mapApiProducts({ products: [{ ...publicRows()[0], priceCents: 12.5 }] }, costs)).toBeNull()
    expect(mapApiProducts({ products: [{ ...publicRows()[0], id: "does-not-exist" }] }, costs)).toBeNull()
  })


  it("deduplicates repeated validation rules and keeps the strictest result", async () => {
    const product = products[0]
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: "validated",
      items: [{ productId: product.id, qty: 1, unitPriceCents: product.priceCents, lineTotalCents: product.priceCents }],
      subtotalCents: product.priceCents, totalCents: product.priceCents, missingProductIds: [],
      sellerDiscount: { appliedPct: 0, maxAllowedPct: 0, reason: "No discount applied." },
      checks: [
        { rule: "products_exist", passed: true, detail: "All products were found." },
        { rule: "products_exist", passed: true, detail: "Product records are valid." },
        { rule: "stock_available", passed: true, detail: "Stock is available." },
        { rule: "stock_available", passed: false, detail: "One line exceeds current stock." },
      ],
    }), { status: 200, headers: { "Content-Type": "application/json" } })))
    try {
      const quote = await getBundleQuote({ items: [{ productId: product.id, qty: 1 }], discountPct: 0, explanation: "test" }, products)
      expect(quote.policy.checks).toHaveLength(2)
      expect(quote.policy.checks.find(check => check.rule === "Products exist")?.passed).toBe(true)
      expect(quote.policy.checks.find(check => check.rule === "Stock available")?.passed).toBe(false)
    } finally { vi.unstubAllGlobals() }
  })

  it("falls back to the local catalog when there is no server", async () => {
    const list = await getProducts()
    expect(list).toHaveLength(products.length)
    expect(getCatalogSource()).toBe("local")
  })
})


describe("dynamic product claims", () => {
  it("derives legacy budget and stock/price claims from current catalog values", () => {
    const original = { ...products.find(product => product.id === "a1")!, isSynthetic: false }
    const underBudget = deriveDynamicProductClaims({ ...original, priceCents: 9000, strengths: ["Within a $150 budget"] })
    expect(underBudget.strengths).toContain("At or below the $150 reference price")
    expect(deriveDynamicProductClaims({ ...underBudget, priceCents: 16000 }).strengths).toContain("Above the $150 reference price")

    // Explicit fixture: the assertion must not depend on catalog copywriting.
    const unavailable = { ...original, stock: 0, priceCents: 20000, strengths: [], limitation: "Out of stock; above $150" }
    expect(deriveDynamicProductClaims(unavailable).limitation).toBe("Out of stock; Above the $150 reference price")
    expect(deriveDynamicProductClaims({ ...unavailable, stock: 3 }).limitation).toBe("Above the $150 reference price")
    expect(deriveDynamicProductClaims({ ...unavailable, stock: 3, priceCents: 12000 }).limitation).toBe("No recorded limitation")
    expect(deriveDynamicProductClaims({ ...deriveDynamicProductClaims(unavailable), stock: 3, priceCents: 12000 }).limitation).toBe("No recorded limitation")
  })
})


describe("synthetic catalog availability claims", () => {
  it("never turns seeded stock values into availability claims", () => {
    const product = { ...products.find(item => item.id === "a1")!, stock: 0, strengths: ["Limited stock: 0"], limitation: "Out of stock" }
    const result = deriveDynamicProductClaims(product)
    expect(result.limitation).not.toMatch(/out of stock/i)
    expect(result.strengths.join(" ")).not.toMatch(/stock/i)
  })
})
