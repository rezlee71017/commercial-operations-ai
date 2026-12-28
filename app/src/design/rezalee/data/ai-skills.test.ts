import { describe, expect, it } from "vitest"
import { runSkill } from "./ai-skills"
import { modelAction } from "./intent-model"
import { products as catalog } from "./demo"
import type { MerchantProduct } from "../types"

const make = (id: string, name: string, priceCents: number) => ({ id, name, priceCents, kind: "mouse", category: "Computing", brand: "A", specs: {}, strengths: [], limitation: "", compatibleWith: [], stock: 5, costCents: 1 }) as unknown as MerchantProduct
const products = [make("a", "Basic Mouse", 1000), make("b", "Mid Mouse", 2000), make("c", "Pro Mouse", 3000)]
const context = { products, cart: [{ productId: "b", qty: 1, unitPriceCents: 2000 }], shownIds: [] }

describe("assistant skills", () => {
  it("analyzes the cart instead of checking out", () => {
    const text = "i have two products in my pocket ready to purchase, analyze it for me"
    expect(runSkill(text, context)).toMatchObject({ cartReview: true })
    expect(modelAction(text, { products, shownIds: [], selectedIds: [], cartIds: ["b"] })?.action.type).not.toBe("checkout")
  })
  it("gives three price tiers", () => {
    expect(runSkill("good, better, best headphones", { ...context, products: catalog, cart: [] })?.comparisonIds).toHaveLength(3)
  })
  it("asks for a gift budget", () => {
    expect(runSkill("I need a gift", context)?.suggestions?.length).toBe(3)
  })
})
