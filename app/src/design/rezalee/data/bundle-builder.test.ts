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
    expect(proposal!.items.every(item => { const product=products.find(product => product.id === item.productId)!; return product.isSynthetic || product.stock > 0 })).toBe(true)
    const total = proposal!.items.reduce((sum, item) => sum + products.find(product => product.id === item.productId)!.priceCents * item.qty, 0)
    expect(total).toBeLessThanOrEqual(15000)
  })

  it("does not return an unrelated template when the goal cannot be matched", () => {
    expect(buildGoalBundle("I need a submarine", 15000, products, bundle)).toBeNull()
  })

  it("never includes zero-stock products when inventory records are live", () => {
    const liveProducts=products.map(product=>({...product,isSynthetic:false}))
    const proposal = buildGoalBundle("headphones", 50000, liveProducts, bundle)
    expect(proposal?.items.some(item => liveProducts.find(product => product.id === item.productId)?.stock === 0)).toBe(false)
  })

  it("does not trust seeded stock counts when building a customer proposal", () => {
    const sampleProducts=products.map(product=>({...product,isSynthetic:true,stock:0}))
    const proposal=buildGoalBundle("headphones",50000,sampleProducts,bundle)
    expect(proposal).not.toBeNull()
    expect(proposal?.explanation).toContain("Availability is checked by the server")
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

  it("recognizes a home-office video-call goal instead of misclassifying it as a creator kit", () => {
    const proposal = buildGoalBundle("Home office for video calls", 200000, products, bundle)
    expect(proposal?.name).toBe("Video-call office setup")
    const kinds = proposal?.items.map(item => products.find(product => product.id === item.productId)!.kind) ?? []
    expect(kinds).toContain("Webcams")
    expect(kinds).toContain("Headphones")
    expect(kinds).not.toContain("Microphones")
  })

  it("respects explicit saver and performance priorities", () => {
    const saver = buildGoalBundle("headphones", 50000, products, bundle, "lowest")
    const pro = buildGoalBundle("headphones", 50000, products, bundle, "performance")
    const price = (proposal: typeof saver) => proposal?.items.reduce((sum, item) => sum + products.find(product => product.id === item.productId)!.priceCents * item.qty, 0) ?? 0
    expect(saver).not.toBeNull()
    expect(pro).not.toBeNull()
    expect(price(saver)).toBeLessThanOrEqual(price(pro))
  })

  it("returns nothing instead of dropping a named item", () => {
    expect(buildGoalBundle("a laptop and a mouse", 20000, products, bundle)).toBeNull()
  })
})
