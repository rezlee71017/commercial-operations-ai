import { beforeEach, describe, expect, it } from "vitest"
import { getCatalogSource, getProducts, mapApiProducts, resetCatalogCache } from "./api"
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

  it("falls back to the local catalog when there is no server", async () => {
    const list = await getProducts()
    expect(list).toHaveLength(products.length)
    expect(getCatalogSource()).toBe("demo")
  })
})