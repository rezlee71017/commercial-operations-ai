import { describe, expect, it } from "vitest"
import { priceHistory } from "../../../core/price-history"
import { runSkill, type SkillContext } from "./ai-skills"
import { products } from "./demo"
import { slotOfKind } from "./taxonomy"
import { parseBudgetCents } from "./understand"

const context = (extra: Partial<SkillContext> = {}): SkillContext => ({ products, cart: [], shownIds: [], ...extra })
const mouse = products.filter(p => slotOfKind(p.kind)?.id === "mouse").sort((a, b) => a.priceCents - b.priceCents)[0]
const byId = new Map(products.map(p => [p.id, p]))

describe("upgrade advisor", () => {
  it("asks first when it knows nothing about the shopper", () => {
    expect(runSkill("what should I upgrade?", context())?.text).toMatch(/what you already have/)
  })
  it("suggests missing partners for owned gear without judging it", () => {
    const reply = runSkill("upgrade my setup", context({ ownedSlots: ["laptop"] }))!
    expect(reply.productIds!.length).toBeGreaterThan(0)
    expect(reply.productIds!.map(id => slotOfKind(byId.get(id)!.kind)?.id)).not.toContain("laptop")
    expect(reply.text).toMatch(/cannot say yours should be replaced/)
  })
  it("uses the exact owned model and only offers dearer products of that type", () => {
    const reply = runSkill("upgrade my mouse", context({ ownedIds: [mouse.id] }))!
    const [owned, ...options] = reply.comparisonIds!
    expect(owned).toBe(mouse.id)
    for (const id of options) expect(byId.get(id)!.priceCents).toBeGreaterThan(mouse.priceCents)
  })
  it("asks which model when it is unknown", () => {
    expect(runSkill("upgrade my mouse", context())?.text).toMatch(/Which model/)
  })
  it("does not take over a resolution request or read it as money", () => {
    expect(runSkill("upgrade to 4k monitor", context())).toBeNull()
    expect(parseBudgetCents("upgrade to 4k monitor")).toBeUndefined()
  })
})

describe("sample price history", () => {
  it("is stable, ends at today's price and is labelled", () => {
    const history = priceHistory("a1", 12900)
    expect(history).toEqual(priceHistory("a1", 12900))
    expect(history.points).toHaveLength(13)
    expect(history.points.at(-1)).toEqual({ daysAgo: 0, priceCents: 12900 })
    expect(history.isSynthetic).toBe(true)
    expect(history.lowCents).toBeGreaterThanOrEqual(12300)
    expect(history.highCents).toBeLessThanOrEqual(14500)
  })
  it("answers in chat with the sample label", () => {
    const reply = runSkill(`price history of ${mouse.name}`, context())!
    expect(reply.text).toMatch(/not real past prices/)
    expect(reply.productIds).toEqual([mouse.id])
  })
})
