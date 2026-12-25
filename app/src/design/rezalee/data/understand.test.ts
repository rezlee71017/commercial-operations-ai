import { describe, expect, it } from "vitest"
import { products } from "./demo"
import { planMission } from "./mission"
import { findSlots, normalize, productsInSlot } from "./taxonomy"
import { parseBudgetCents, understand, type Intent, type UnderstandContext } from "./understand"

const cheap = (slot: string) => productsInSlot(slot, products).sort((a, b) => a.priceCents - b.priceCents || a.id.localeCompare(b.id))[0]
const ctx = (extra: Partial<UnderstandContext> = {}): UnderstandContext => ({ products, shownIds: [], cartIds: [], ...extra })
const is = <T extends Intent["type"]>(intent: Intent | null, type: T) => {
  expect(intent?.type).toBe(type)
  return intent as Extract<Intent, { type: T }>
}

describe("understand", () => {
  it.each([
    ["under $1,500", 150000], ["budget is 1.5k", 150000], ["with 800 dollars", 80000],
    ["less than 75", 7500], ["I can spend $2000 max", 200000],
  ])("reads money from %s", (text, cents) => expect(parseBudgetCents(text)).toBe(cents))

  it("does not read sizes as money", () => {
    expect(parseBudgetCents("a 27 inch 144 Hz monitor")).toBeUndefined()
  })

  it("forgives small typos and finds several needs", () => {
    expect(findSlots(normalize("a moniter, a keybord and headphnes")).map(s => s.slot)).toEqual(["monitor", "keyboard", "headphones"])
  })

  it.each(["add the cheapest monitor", "please add the cheapest monitor to my cart", "I'll take the cheapest monitor", "gimme the cheapest monitor", "put the cheapest monitor in my basket", "can you grab the cheapest monitor"])("adds with the phrasing: %s", text => {
    expect(is(understand(text, ctx()), "add").items).toEqual([{ productId: cheap("monitor").id, qty: 1 }])
  })

  it("adds several items with quantities", () => {
    const intent = is(understand("add two of the cheapest chargers and a cheapest mouse to my cart", ctx()), "add")
    expect(intent.items).toEqual([{ productId: cheap("charger").id, qty: 2 }, { productId: cheap("mouse").id, qty: 1 }])
  })

  it("offers a choice instead of guessing, keeping the quantity", () => {
    const intent = is(understand("add 2 headphones", ctx()), "add")
    expect(intent.items).toEqual([])
    expect(intent.choose[0]).toMatchObject({ qty: 2 })
  })

  it("edits the cart", () => {
    const item = cheap("charger")
    const context = ctx({ cartIds: [item.id] })
    expect(is(understand("get rid of the charger", context), "remove").items).toEqual([{ productId: item.id, qty: 0 }])
    expect(is(understand("set the charger quantity to 3", context), "set_qty").qty).toBe(3)
    is(understand("empty my bag", context), "clear_cart")
    is(understand("what's in my cart?", context), "show_cart")
    is(understand("checkout", context), "checkout")
  })

  it("leaves questions and negations to the assistant", () => {
    expect(understand("should I add a monitor?", ctx())).toBeNull()
    expect(understand("don't add anything yet", ctx())).toBeNull()
    expect(understand("what is your return policy?", ctx())).toBeNull()
  })

  it("searches one product type within a limit", () => {
    const intent = is(understand("show me headphones under 150", ctx()), "search")
    expect(intent.productIds.length).toBeGreaterThan(0)
  })

  it("runs the phase 1 story: desk setup under $1,500, monitor already owned", () => {
    const { mission } = is(understand("Desk setup under $1,500, I own a monitor", ctx()), "mission")
    expect(mission.budgetCents).toBe(150000)
    expect(mission.owned).toEqual(["monitor"])
    const plan = planMission(mission, products)
    expect(plan.lines.map(l => l.slot)).toEqual(expect.arrayContaining(["keyboard", "mouse"]))
    expect(plan.lines.some(l => l.slot === "monitor")).toBe(false)
    expect(plan.overByCents).toBe(0)
    expect(plan.lines.every(l => l.product.stock > 0 || l.product.isSynthetic)).toBe(true)
  })

  it("never exceeds a tight budget", () => {
    const { mission } = is(understand("gaming setup under $300", ctx()), "mission")
    const plan = planMission(mission, products)
    expect(plan.totalCents).toBeLessThanOrEqual(30000)
    expect(plan.missing.length).toBeGreaterThan(0)
  })

  it("adjusts the running mission", () => {
    const { mission } = is(understand("video call setup under $600", ctx()), "mission")
    const context = ctx({ mission })
    expect(is(understand("make it cheaper", context), "mission_update").patch).toEqual({ style: "saver" })
    expect(is(understand("raise my budget to $900", context), "mission_update").patch).toEqual({ budgetCents: 90000 })
    expect(is(understand("I already have a webcam", context), "mission_update").patch).toEqual({ own: ["webcam"] })
    expect(is(understand("add a mouse to the setup", context), "mission_update").patch.need).toEqual([{ slot: "mouse", qty: 1 }])
  })
})
