import { products as demoProducts } from "./demo"
import { describe, expect, it, beforeEach, vi } from "vitest"
import { sendMessage, _test, buildProductReasons, extractStatedBudgetCents } from "./chatAdapter"
import { products } from "./demo"

const { hasWord, deterministicMatch } = _test

describe("hasWord (word-boundary matching)", () => {
  it("matches whole words and multi-word phrases", () => {
    expect(hasWord("need led lights", "led")).toBe(true)
    expect(hasWord("ring light for desk", "ring light")).toBe(true)
    expect(hasWord("gan charger under 50", "gan")).toBe(true)
    expect(hasWord("usb-c cable", "usb-c")).toBe(true)
  })

  it("does not match substrings inside other words", () => {
    expect(hasWord("folded laptop stand", "led")).toBe(false)
    expect(hasWord("organic materials", "gan")).toBe(false)
    expect(hasWord("microphone array", "mic")).toBe(false)
    expect(hasWord("need a mic for calls", "mic")).toBe(true)
    expect(hasWord("dynamic range", "mic")).toBe(false)
  })

  it("is case-insensitive via lowercased haystack", () => {
    expect(hasWord("led strip", "LED")).toBe(true)
  })
})

describe("deterministicMatch parsing", () => {
  beforeEach(() => {
    deterministicMatch({ sessionId: "t", message: "reset context headphones" }, products)
  })


  it("keeps deterministic follow-up context isolated per conversation", () => {
    const sessionA = "conversation-a-isolation"
    const sessionB = "conversation-b-isolation"
    deterministicMatch({ sessionId: sessionA, message: "headphones for commuting" }, products)
    deterministicMatch({ sessionId: sessionB, message: "wireless mouse for laptop" }, products)
    const followUpA = deterministicMatch({ sessionId: sessionA, message: "better specs" }, products)
    const followUpB = deterministicMatch({ sessionId: sessionB, message: "better specs" }, products)
    const kindsA = followUpA.usedProductIds.map(id => products.find(product => product.id === id)?.kind)
    const kindsB = followUpB.usedProductIds.map(id => products.find(product => product.id === id)?.kind)
    expect(kindsA.every(kind => kind === "Headphones")).toBe(true)
    expect(kindsB.every(kind => kind === "Mice")).toBe(true)
    _test.clearSession(sessionA); _test.clearSession(sessionB)
  })


  it("uses structured rejected-product context instead of synthetic transcript turns", () => {
    const response = deterministicMatch({
      sessionId: "reject-test",
      message: "headphones for commuting",
      context: { rejectedProductIds: ["a1"] },
      history: [{ role: "user", content: "Please do not recommend product a1 (QuietForm H1) in this conversation." }],
    }, products)
    expect(response.usedProductIds).not.toContain("a1")
    _test.clearSession("reject-test")
  })

  it("uses structured shown-product context for non-repeating follow-ups", () => {
    const sessionId = "shown-context-test"
    const first = deterministicMatch({ sessionId, message: "headphones for commuting" }, products)
    const next = deterministicMatch({ sessionId, message: "another option", context: { shownProductIds: first.usedProductIds } }, products)
    expect(next.usedProductIds.some(id => first.usedProductIds.includes(id))).toBe(false)
    expect(next.usedProductIds.every(id => products.find(product => product.id === id)?.kind === "Headphones")).toBe(true)
    _test.clearSession(sessionId)
  })

  it("parses budget", async () => {
    const res = await sendMessage({ sessionId: "t", message: "headphones under $100" })
    expect(res.usedProductIds.length).toBeGreaterThan(0)
    for (const id of res.usedProductIds) {
      const p = products.find(x => x.id === id)!
      expect(p.priceCents).toBeLessThanOrEqual(10000)
    }
  })

  it("parses brand with word boundary", async () => {
    const res = await sendMessage({ sessionId: "t", message: "SONORA headphones" })
    expect(res.usedProductIds.length).toBeGreaterThan(0)
    for (const id of res.usedProductIds) {
      expect(products.find(x => x.id === id)!.brand.toLowerCase()).toBe("sonora")
    }
  })

  it("parses kind without substring false positives (led)", async () => {
    const res = await sendMessage({ sessionId: "t", message: "folded laptop stand under 200" })
    const kinds = res.usedProductIds.map(id => products.find(x => x.id === id)?.kind ?? "")
    expect(kinds.every(k => !/light|led/i.test(k))).toBe(true)
  })

  it("parses compare intent", async () => {
    const res = await sendMessage({ sessionId: "t", message: "compare headphones under 150" })
    const hasCompare = res.blocks.some(b => b.type === "comparison_table")
    const hasCards = res.blocks.some(b => b.type === "product_cards")
    expect(hasCompare || hasCards).toBe(true)
  })

  it("returns no_match when constraints cannot be satisfied", async () => {
    const res = await sendMessage({ sessionId: "t", message: "headphones under $1" })
    expect(res.blocks.some(b => b.type === "no_match")).toBe(true)
  })
})


describe("remote assistant adapter", () => {
  it("routes messages, bounded history and identifiers to the same-origin API without catalog snapshots", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: "answered",
      answer: "Here are two catalog options.",
      recommendedProductIds: [products[0].id],
      toolTrace: [{ tool: "search_products", inputs: { query: "headphones" }, resultSummary: "Returned 1 catalog product(s).", productIds: [products[0].id], ok: true }],
    }), { status: 200, headers: { "Content-Type": "application/json" } }))
    const request = { sessionId: "session-1", message: "headphones", history: [{ role: "user" as const, content: "hello" }], context: { budgetCents: 12000, cart: [{ productId: "cart-p1", qty: 2 }] } }
    const result = await sendMessage(request, products, { fetchFn: fetchFn as unknown as typeof fetch })
    expect(fetchFn).toHaveBeenCalledOnce()
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe("/api/assistant")
    expect(JSON.parse(init.body)).toEqual({ sessionId: "session-1", message: "headphones", history: request.history, context: request.context })
    expect(init.body).not.toContain("catalogSnapshot")
    expect(result.usedProductIds).toEqual([products[0].id])
    expect(result.toolTrace?.[0].tool).toBe("search_products")
    expect(result.blocks.some(block => block.type === "product_cards")).toBe(true)
  })

  it("filters rejected and already-shown products from remote recommendations", async () => {
    const hidden = products[0].id
    const shown = products[1].id
    const fetchFn = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "answered", answer: "Options found.", recommendedProductIds: [hidden, shown, products[2].id] }), { status: 200, headers: { "Content-Type": "application/json" } }))
    const result = await sendMessage({ sessionId: "filtered-remote", message: "another option", context: { rejectedProductIds: [hidden], shownProductIds: [shown] } }, products, { fetchFn: fetchFn as unknown as typeof fetch })
    expect(result.usedProductIds).toEqual([products[2].id])
  })

  it("falls back to deterministic catalog matching when the API fails", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new Error("service unavailable"))
    const result = await sendMessage({ sessionId: "session-2", message: "headphones under $100" }, products, { fetchFn: fetchFn as unknown as typeof fetch })
    expect(result.offlineFallback).toBe(true)
    expect(result.blocks.length).toBeGreaterThan(0)
  })

  it("falls back when the assistant request times out", async () => {
    vi.useFakeTimers()
    const fetchFn = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("timeout", "AbortError")), { once: true })
    }))
    const pending = sendMessage({ sessionId: "session-timeout", message: "headphones" }, products, { fetchFn: fetchFn as unknown as typeof fetch, timeoutMs: 10 })
    await vi.advanceTimersByTimeAsync(10)
    const result = await pending
    expect(result.offlineFallback).toBe(true)
    vi.useRealTimers()
  })

  it("propagates an explicit user abort instead of returning fallback suggestions", async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(sendMessage({ sessionId: "session-3", message: "headphones" }, products, { signal: controller.signal, fetchFn: vi.fn() as unknown as typeof fetch })).rejects.toMatchObject({ name: "AbortError" })
  })

  it("uses explicitly saved budget and brand preferences in offline fallback", async () => {
    const result = await sendMessage({ sessionId: "saved-context", message: "Find headphones", context: { budgetCents: 15000, preferredBrands: ["SONORA"] } }, products, { fetchFn: vi.fn().mockRejectedValue(new Error("offline")) as unknown as typeof fetch })
    expect(result.offlineFallback).toBe(true)
    const cards = result.blocks.find(block => block.type === "product_cards")
    if (cards?.type === "product_cards") {
      for (const id of cards.productIds) {
        const product = products.find(item => item.id === id)
        expect(product?.priceCents).toBeLessThanOrEqual(15000)
        expect(product?.brand.toLowerCase()).toBe("sonora")
      }
    }
  })

  it("builds recommendation reasons only from catalog values and stated preferences", () => {
    const product = products[0]
    const reasons = buildProductReasons(products, [product.id], { sessionId: "reason", message: "find it", context: { budgetCents: product.priceCents + 100, preferredBrands: [product.brand] } })
    expect(reasons[product.id]).toContain("Within your")
    expect(reasons[product.id]).toContain(product.brand)
  })

  it("does not expose seeded stock quantities in offline product recommendations", async () => {
    const sampleProducts=products.map(product=>({...product,isSynthetic:true}))
    const result=await sendMessage({sessionId:"sample-stock",message:"headphones"},sampleProducts,{fetchFn:vi.fn().mockRejectedValue(new Error("offline")) as unknown as typeof fetch})
    const cards=result.blocks.find(block=>block.type==="product_cards")
    if(cards?.type==="product_cards") for(const id of cards.productIds) expect(cards.reasons?.[id]??"").not.toMatch(/\b\d+\s+(?:units|in stock|available)\b/i)
  })
})


describe("explicit memory extraction", () => {
  it("extracts only explicit budget statements into integer cents", () => {
    expect(extractStatedBudgetCents("headphones under $120.50")).toBe(12050)
    expect(extractStatedBudgetCents("my budget is 300 USD")).toBe(30000)
    expect(extractStatedBudgetCents("compare two headphones")).toBeUndefined()
    expect(extractStatedBudgetCents("under $0")).toBeUndefined()
  })
})



describe("conversation-scoped offline follow-ups", () => {
  beforeEach(() => _test.previousRequestBySession.clear())

  it("keeps the original product topic for the Better specifications suggestion", () => {
    deterministicMatch({ sessionId: "chat-a", message: "I need headphones" }, products)
    const result = deterministicMatch({ sessionId: "chat-a", message: "Better specifications" }, products)
    const selected = result.usedProductIds.map(id => products.find(product => product.id === id))
    expect(selected.length).toBeGreaterThan(0)
    expect(selected.every(product => product?.kind.toLowerCase().includes("headphone"))).toBe(true)
  })

  it("treats a new explicit product request as a new topic in the same conversation", () => {
    deterministicMatch({ sessionId: "chat-a", message: "I need headphones" }, products)
    const result = deterministicMatch({ sessionId: "chat-a", message: "I need a keyboard" }, products)
    const selected = result.usedProductIds.map(id => products.find(product => product.id === id))
    expect(selected.length).toBeGreaterThan(0)
    expect(selected.every(product => product?.kind.toLowerCase().includes("keyboard"))).toBe(true)
  })

  it("does not leak one conversation topic into another", () => {
    deterministicMatch({ sessionId: "chat-a", message: "I need headphones" }, products)
    const result = deterministicMatch({ sessionId: "chat-b", message: "Better specifications" }, products)
    expect(result.usedProductIds).not.toEqual([])
    expect(_test.previousRequestBySession.get("chat-a")).toContain("headphones")
    expect(_test.previousRequestBySession.get("chat-b")).toBe("Better specifications")
  })

  it.each([
    "Show a cheaper option",
    "Compare these options",
    "What goes well with this?",
    "What goes well with these?",
    "Better specifications",
    "Show accessories",
    "Show related products",
    "Raise my budget",
    "Change my requirements",
    "Compare alternatives",
    "Lower price",
  ])("recognizes the suggestion chip: %s", (suggestion: string) => {
    deterministicMatch({ sessionId: "chip-chat", message: "I need headphones" }, products)
    const result = deterministicMatch({ sessionId: "chip-chat", message: suggestion }, products)
    expect(result.usedProductIds.length).toBeGreaterThan(0)
  })
})

describe("selected-product comparison without the AI service", () => {
  it("compares exactly the customer's selection", async () => {
    const ids = demoProducts.slice(0, 2).map(product => product.id)
    const offline = async () => new Response(null, { status: 503 })
    const response = await sendMessage(
      { sessionId: "compare", message: "Compare these selected products.", context: { comparedIds: ids, scenario: "comparison" } },
      demoProducts,
      { fetchFn: offline as typeof fetch },
    )
    expect(response.usedProductIds).toEqual(ids)
    expect(response.blocks.some(block => block.type === "comparison_table")).toBe(true)
  })
})
