import { beforeEach, describe, expect, it } from "vitest"
import { deriveDynamicProductClaims, getCatalogSource, getProducts, mapApiProducts, resetCatalogCache } from "./api"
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
    expect(mapped?.find(product => product.id === "a3")?.limitation).toBe("Out of stock; Above the $150 reference price")
  })

  it("rejects unexpected payloads so the caller can fall back", () => {
    expect(mapApiProducts(null, costs)).toBeNull()
    expect(mapApiProducts({ products: [] }, costs)).toBeNull()
    expect(mapApiProducts({ products: [{ ...publicRows()[0], priceCents: 12.5 }] }, costs)).toBeNull()
    expect(mapApiProducts({ products: [{ ...publicRows()[0], id: "does-not-exist" }] }, costs)).toBeNull()
  })

  it("falls back to the local catalog when there is no server", async () => {
    const list = await getProducts()
    expect(list).toHaveLength(products.length)
    expect(getCatalogSource()).toBe("demo")
  })
})


describe("dynamic product claims", () => {
  it("derives legacy budget and stock/price claims from current catalog values", () => {
    const original = products.find(product => product.id === "a1")!
    const underBudget = deriveDynamicProductClaims(original)
    expect(underBudget.strengths).toContain("At or below the $150 reference price")
    expect(deriveDynamicProductClaims({ ...underBudget, priceCents: 16000 }).strengths).toContain("Above the $150 reference price")

    const unavailable = products.find(product => product.id === "a3")!
    expect(deriveDynamicProductClaims(unavailable).limitation).toBe("Out of stock; Above the $150 reference price")
    expect(deriveDynamicProductClaims({ ...unavailable, stock: 3 }).limitation).toBe("Above the $150 reference price")
    expect(deriveDynamicProductClaims({ ...unavailable, stock: 3, priceCents: 12000 }).limitation).toBe("No recorded limitation")
    expect(deriveDynamicProductClaims({ ...deriveDynamicProductClaims(unavailable), stock: 3, priceCents: 12000 }).limitation).toBe("No recorded limitation")
  })
})
