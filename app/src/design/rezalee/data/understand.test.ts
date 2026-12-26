import { describe, expect, it } from "vitest"
import { products } from "./demo"
import { answerQuestion } from "./answers"
import { checkFit } from "./compatibility"
import { readList } from "./files"
import { checkWatches, EMPTY_MEMORY, remember } from "./memory"
import { compatibilityNotes, createMission, planMission } from "./mission"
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

describe("memory, watches and grounded answers", () => {
  const brand = products[0].brand
  it("remembers tastes and possessions", () => {
    expect(is(understand(`I prefer ${brand}`, ctx()), "remember").patch).toEqual({ like: [brand] })
    expect(is(understand(`I don't like ${brand}`, ctx()), "remember").patch).toEqual({ avoid: [brand] })
    expect(is(understand("I already have a monitor", ctx()), "remember").patch).toEqual({ own: ["monitor"] })
    is(understand("what do you know about me?", ctx()), "show_memory")
  })
  it("watches a price and alerts only when it drops", () => {
    const item = products[0]
    const { patch } = is(understand(`notify me when ${item.name} gets cheaper`, ctx()), "remember")
    const memory = remember(EMPTY_MEMORY, patch)
    expect(checkWatches(memory, products)).toEqual([])
    expect(checkWatches(memory, [{ ...item, priceCents: item.priceCents - 100 }])).toHaveLength(1)
  })
  it("keeps avoided brands out of a plan", () => {
    const { mission } = is(understand("desk setup under $1500", ctx()), "mission")
    const avoided = planMission(mission, products).lines[0].product.brand
    expect(planMission(mission, products, { avoids: [avoided] }).lines.some(l => l.product.brand === avoided)).toBe(false)
  })
  it("answers from recorded fields and admits what is not recorded", () => {
    const phones = productsInSlot("headphones", products).slice(0, 3)
    expect(answerQuestion(`what is the battery life of ${phones[0].name}?`, products, [])?.text).toMatch(/battery/i)
    expect(answerQuestion("which one is better for travel?", products, phones.map(p => p.id))).not.toBeNull()
    expect(answerQuestion("what is your return policy?", products, [])).toBeNull()
  })
})

describe("compatibility inside a plan", () => {
  const base = { ...products[0], stock: 5 }
  const item = (id: string, kind: string, priceCents: number, compatibility: Record<string, "confirmed" | "conflict"> = {}) => ({ ...base, id, kind, priceCents, compatibility })
  it("never adds a recorded conflict when another option exists, and reports confirmed pairs", () => {
    const catalog = [item("k", "Keyboards", 5000), item("bad", "Mice", 1000, { k: "conflict" }), item("good", "Mice", 2000, { k: "confirmed" })]
    const mission = createMission({ goal: "keyboard and mouse", wanted: [{ slot: "keyboard", qty: 1 }, { slot: "mouse", qty: 1 }], onlyWanted: true, style: "saver" })!
    const plan = planMission(mission, catalog)
    expect(plan.lines.map(l => l.product.id)).toEqual(["k", "good"])
    expect(compatibilityNotes(plan.lines).works).toHaveLength(1)
  })
})

describe("compatibility and lists", () => {
  it("answers every pair in the catalog with a reason", () => {
    const sample = products.filter((_, i) => i % 3 === 0)
    for (const a of sample) for (const b of sample) if (a.id !== b.id) {
      const fit = checkFit(a, b)
      expect(fit.state).not.toBe("unknown")
      expect(fit.reason.length).toBeGreaterThan(10)
    }
  })
  it("flags an underpowered laptop charger", () => {
    const laptop = productsInSlot("laptop", products)[0]
    const weak = { ...productsInSlot("charger", products)[0], specs: { Output: "20 W" }, compatibility: {} }
    expect(checkFit(weak, { ...laptop, compatibility: {} }).state).toBe("no")
  })
  it("reads a shopping list with quantities", () => {
    expect(readList("item,qty\nmouse,2\n1x keyboard\nbanana", products)).toEqual({ wanted: [{ slot: "mouse", qty: 2 }, { slot: "keyboard", qty: 1 }], unknown: ["banana"] })
  })
  it("alerts only once a price target is reached", () => {
    const item = products[0]
    const memory = { ...EMPTY_MEMORY, watches: [{ productId: item.id, kind: "price" as const, priceCents: item.priceCents, targetCents: item.priceCents - 2000 }] }
    expect(checkWatches(memory, [{ ...item, priceCents: item.priceCents - 100 }])).toEqual([])
    expect(checkWatches(memory, [{ ...item, priceCents: item.priceCents - 2000 }])).toHaveLength(1)
  })
})
