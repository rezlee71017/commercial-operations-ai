import { describe, expect, it } from "vitest"
import { rezleeProducts } from "../../../data/rezlee-catalog"
import { categories, products } from "./demo"

describe("store and database catalogs", () => {
  it("list the same products, so the store never silently falls back to an old copy", () => {
    expect(products.map(p => p.id).sort()).toEqual(rezleeProducts.map(p => p.id).sort())
    expect(products.every(p => categories.includes(p.category))).toBe(true)
  })
})
