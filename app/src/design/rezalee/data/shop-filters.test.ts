import { describe, expect, it } from "vitest"
import { activeFilters, DEFAULT_MAX_PRICE } from "./shop-filters"

const none = { query: "", category: "All", brand: "All", maxPrice: DEFAULT_MAX_PRICE, stockOnly: false, specKey: "All", specValue: "All" }

describe("active shop filters", () => {
  it("is empty for the default view", () => {
    expect(activeFilters(none)).toEqual([])
  })
  it("lists each applied filter once", () => {
    const applied = activeFilters({ ...none, query: " usb ", brand: "Nova", maxPrice: 100, specKey: "Weight", specValue: "200 g" })
    expect(applied.map(item => item.id)).toEqual(["query", "brand", "maxPrice", "spec"])
  })
  it("ignores a specification field with no chosen value", () => {
    expect(activeFilters({ ...none, specKey: "Weight" })).toEqual([])
  })
})
