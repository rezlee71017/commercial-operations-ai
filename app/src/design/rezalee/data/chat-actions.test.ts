import { describe, expect, it } from "vitest"
import { rezleeProducts } from "../../../data/rezlee-catalog"
import type { MerchantProduct } from "../types"
import { compareRows, parseChatAction, reviewCart, type ActionContext } from "./chat-actions"

const products = rezleeProducts as unknown as MerchantProduct[]
const [first, second] = products.filter(p => p.stock > 0 && p.kind === products[0].kind)
const context: ActionContext = { products, shownIds: [first.id, second.id], selectedIds: [], cartIds: [first.id] }

describe("chat actions", () => {
  it("adds a named product and resolves 'the second one'", () => {
    expect(parseChatAction(`Please add ${first.name} to my cart.`, context)).toMatchObject({ type: "add", items: [{ productId: first.id, qty: 1 }] })
    expect(parseChatAction("add the second one to cart", context)).toMatchObject({ type: "add", items: [{ productId: second.id, qty: 1 }] })
  })
  it("asks instead of guessing when several products match", () => {
    const action = parseChatAction(`add ${first.kind} to my cart`, context)
    expect(action?.type === "add" && action.choose.length).toBe(1)
  })
  it("removes only from what is in the cart", () => {
    expect(parseChatAction("remove it from my bag", context)).toMatchObject({ type: "remove", items: [{ productId: first.id, qty: 0 }] })
    const miss = parseChatAction(`remove ${second.name} from my cart`, context)
    expect(miss?.type === "remove" && miss.items.length).toBe(0)
  })
  it("compares named products, shown products and a product kind", () => {
    expect(parseChatAction(`compare ${first.name} and ${second.name}`, context)).toEqual({ type: "compare", productIds: [first.id, second.id] })
    expect(parseChatAction("compare these", context)).toEqual({ type: "compare", productIds: [first.id, second.id] })
    const byKind = parseChatAction(`compare 2 ${first.kind}`, context)
    expect(byKind?.type === "compare" && byKind.productIds.length).toBe(2)
  })
  it("leaves open questions to the assistant", () => {
    expect(parseChatAction("why is this one better for video calls?", context)).toBeNull()
    expect(parseChatAction("add this to my setup", context)).toBeNull()
  })
  it("reviews the cart with real catalog prices", () => {
    expect(parseChatAction("Review my cart", context)).toEqual({ type: "review_cart" })
    const review = reviewCart([{ productId: first.id, qty: 2, unitPriceCents: first.priceCents }], products)
    expect(review.totalCents).toBe(first.priceCents * 2)
    expect(review.extras.every(p => p.id !== first.id)).toBe(true)
    if (review.items[0].cheaper) expect(review.items[0].cheaper.priceCents).toBeLessThan(first.priceCents)
    expect(compareRows([first, second]).some(row => row.label === "brand")).toBe(true)
  })
})
