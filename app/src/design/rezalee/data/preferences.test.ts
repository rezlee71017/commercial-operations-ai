import { describe, expect, it } from "vitest"
import { preferenceMatches, rankByPreferences } from "./preferences"

const items = [
  { id: "a", brand: "Nova", category: "Audio", priceCents: 9000 },
  { id: "b", brand: "Sonora", category: "Audio", priceCents: 4000 },
  { id: "c", brand: "Nova", category: "Computing", priceCents: 3000 },
]

describe("shopper preference ranking", () => {
  it("keeps catalog order when nothing is saved", () => {
    expect(rankByPreferences(items, { brands: [], categories: [] })).toBe(items)
  })
  it("moves stronger matches first without hiding products", () => {
    const ranked = rankByPreferences(items, { brands: ["sonora"], categories: ["Audio"], budgetCents: 5000 })
    expect(ranked.map(item => item.id)).toEqual(["b", "a", "c"])
  })
  it("reports only saved preferences as reasons", () => {
    expect(preferenceMatches(items[0], { brands: [], categories: ["Audio"] })).toEqual(["preferred category"])
  })
})
