import { beforeEach, describe, expect, it, vi } from "vitest"
import { getCatalogSource, getProducts, getBundleQuote, mapApiProducts, resetCatalogCache } from "./api"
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
    expect(mapApiProducts({ products: publicRows(), categories: [] }, costs)).toEqual(products)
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