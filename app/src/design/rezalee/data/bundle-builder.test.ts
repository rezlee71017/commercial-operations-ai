import { describe, expect, it } from "vitest"
import { buildGoalBundle } from "./bundle-builder"
import { products, bundle } from "./demo"

describe("goal-based bundle selection", () => {
  it("selects audio products and catalog-compatible accessories within budget", () => {
    const proposal = buildGoalBundle("I need a headset for calls", 15000, products, bundle)
    expect(proposal).not.toBeNull()
    const ids = proposal!.items.map(item => item.productId)
    expect(ids).toContain("a2")
    expect(ids).toContain("m1")
    expect(proposal!.items.every(item => products.find(product => product.id === item.productId)!.stock > 0)).toBe(true)
    const total = proposal!.items.reduce((sum, item) => sum + products.find(product => product.id === item.productId)!.priceCents * item.qty, 0)
    expect(total).toBeLessThanOrEqual(15000)
  })

  it("does not return an unrelated template when the goal cannot be matched", () => {
    expect(buildGoalBundle("I need a submarine", 15000, products, bundle)).toBeNull()
  })

  it("never includes out-of-stock products", () => {
    const proposal = buildGoalBundle("headphones", 50000, products, bundle)
    expect(proposal?.items.some(item => products.find(product => product.id === item.productId)?.stock === 0)).toBe(false)
  })

  const kindsFor = (goal: string, budget: number) =>
    buildGoalBundle(goal, budget, products, bundle)?.items.map(item => products.find(product => product.id === item.productId)!.kind) ?? null

  it.each([
    ["a gaming laptop setup", 150000, ["Laptops"]],
    ["keyboard and mouse for office", 20000, ["Keyboards", "Mice"]],
    ["security camera for my home", 20000, ["Smart cameras"]],
    ["a good headset for calls", 30000, ["Headphones"]],
    ["a creator kit for video", 30000, ["Microphones"]],
  ])("keeps what was asked for: %s", (goal, budget, expected) => {
    expect(kindsFor(goal, budget)).toEqual(expect.arrayContaining(expected))
  })

  it("returns nothing instead of dropping a named item", () => {
    expect(buildGoalBundle("a laptop and a mouse", 20000, products, bundle)).toBeNull()
  })
})
