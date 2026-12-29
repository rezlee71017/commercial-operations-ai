import { describe, expect, it } from "vitest"
import { runSkill } from "./ai-skills"
import { extractStatedBudgetCents, sendMessage } from "./chatAdapter"
import { products } from "./demo"
import { parseBudgetCents } from "./understand"

const offline = (async () => new Response("{}", { status: 503 })) as unknown as typeof fetch
const byId = new Map(products.map(p => [p.id, p]))

async function found(message: string, sessionId: string) {
  const reply = await sendMessage({ sessionId, message }, products, { fetchFn: offline })
  return reply.blocks.flatMap(b => (b.type === "product_cards" ? b.productIds : [])).map(id => byId.get(id)!)
}

describe("stated budget", () => {
  it.each([
    ["headphones under $1,200", 120000],
    ["budget 1.5k laptop", 150000],
    ["monitor up to 300", 30000],
  ])("reads %s the same way everywhere", (text, cents) => {
    expect(extractStatedBudgetCents(text)).toBe(cents)
    expect(parseBudgetCents(text)).toBe(cents)
  })
  it.each(["upgrade to 4k monitor", "I want to 2x my speed", "a charger under 100 w", "power bank around 10000 mah"])("does not invent money from %s", text => {
    expect(parseBudgetCents(text)).toBeUndefined()
  })
})

describe("offline product search", () => {
  it.each([
    ["monitor up to 300", "Monitors"],
    ["a tablet please", "Tablets"],
    ["show me phones", "Phones"],
    ["a monitor for my laptop", "Monitors"],
  ])("returns the requested type for %s", async (message, kind) => {
    const items = await found(message, message)
    expect(items.length).toBeGreaterThan(0)
    expect(items.every(p => p.kind === kind)).toBe(true)
  })
  it("lets a new budget replace the earlier one in the same conversation", async () => {
    await found("monitor under $150", "budget-change")
    const items = await found("under $300", "budget-change")
    expect(items.every(p => p.priceCents <= 30000)).toBe(true)
  })
})

describe("AI Mode skills", () => {
  const context = { products, cart: [], shownIds: [products[0].id] }
  it.each(["how do I save money on these?", "don't save these", "can these save battery on my laptop list"])("does not write a plan for %s", text => {
    expect(runSkill(text, context)?.saveIds).toBeUndefined()
  })
  it.each(["save this", "please save these to my plan", "save my cart to my plan"])("saves for %s", text => {
    const cart = [{ productId: products[0].id, qty: 1, unitPriceCents: products[0].priceCents }]
    expect(runSkill(text, { ...context, cart })?.saveIds?.length).toBe(1)
  })
  it("suggests pairings for a laptop from recorded specifications", () => {
    const reply = runSkill("what goes well with a laptop", { ...context, shownIds: [] })
    const kinds = reply!.productIds!.map(id => byId.get(id)!.kind)
    expect(kinds).toEqual(["Mice", "Monitors", "Docks and hubs"])
  })
})
