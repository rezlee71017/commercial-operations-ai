import { describe, expect, it } from "vitest"
import { deterministicCommandInterpreter } from "./command-interpreter"
import type { MerchantProduct } from "../types"

const products: MerchantProduct[] = [
  { id: "m1", name: "Sonora Wireless Mouse", brand: "SONORA", category: "Computing", kind: "Mice", priceCents: 5000, costCents: 3000, stock: 3, imageUrl: "/m1.webp", specs: {}, strengths: [], limitation: "", compatibleWith: [], complementaryWith: [], compatibility: {}, isSynthetic: false },
  { id: "h1", name: "Sonora Studio Headphones", brand: "SONORA", category: "Audio", kind: "Headphones", priceCents: 10000, costCents: 8000, stock: 12, imageUrl: "/h1.webp", specs: {}, strengths: [], limitation: "", compatibleWith: [], complementaryWith: [], compatibility: {}, isSynthetic: false },
]

describe("deterministic seller command interpreter", () => {
  it("previews stock targets and requires approval", () => {
    const result = deterministicCommandInterpreter.parse("restock mice under 5 by 20", products)
    expect(result.kind).toBe("restock")
    if (result.kind === "restock") expect(result.products).toMatchObject([{ before: 3, after: 20 }])
    expect(result.requiresApproval).toBe(true)
  })

  it("calculates low-margin products without mutating the catalog", () => {
    const result = deterministicCommandInterpreter.parse("show products with margin below 25%", products)
    expect(result.kind).toBe("margin")
    if (result.kind === "margin") expect(result.products.map(item => item.product.id)).toEqual(["h1"])
  })

  it("previews requested discount and margin impact without presenting a chargeable price", () => {
    const result = deterministicCommandInterpreter.parse("discount Sonora headphones 10%", products)
    expect(result.kind).toBe("discount")
    if (result.kind === "discount") expect(result.products[0]).toMatchObject({ requestedDiscountPct: 10, beforeMarginPct: 20, afterMarginPct: 11.11111111111111 })
    expect(result.requiresApproval).toBe(true)
  })

  it("filters order queries using supplied non-synthetic order records", () => {
    const result = deterministicCommandInterpreter.parse("orders from last week over $200", products, { now: Date.parse("2026-12-15T12:00:00.000Z"), orders: [
      { id:"o1", status:"paid", totalCents:25000, createdAt:"2026-12-14T12:00:00.000Z", isSynthetic:false },
      { id:"o2", status:"paid", totalCents:40000, createdAt:"2026-12-14T12:00:00.000Z", isSynthetic:true },
      { id:"o3", status:"paid", totalCents:15000, createdAt:"2026-12-14T12:00:00.000Z", isSynthetic:false },
    ] })
    expect(result.kind).toBe("orders")
    if(result.kind==="orders") expect(result.orders.map(order=>order.id)).toEqual(["o1"])
  })

  it("creates editable reply drafts only from supplied one-star reviews", () => {
    const result = deterministicCommandInterpreter.parse("draft replies for 1-star reviews", products, { reviews: [
      { id:"r1", productId:"a1", customer:"Sample", rating:1, title:"Did not fit", body:"The device did not fit my setup.", isSynthetic:true },
      { id:"r2", productId:"a2", customer:"Sample", rating:5, title:"Great", body:"Works well.", isSynthetic:true },
    ] })
    expect(result.kind).toBe("reviews")
    if(result.kind==="reviews") expect(result.reviews).toHaveLength(1)
    expect(deterministicCommandInterpreter.parse("orders from last week over $200",products).kind).toBe("unsupported")
  })
})
