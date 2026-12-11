import { describe, expect, it, beforeEach, vi } from "vitest"
import { sendMessage, _test } from "./chatAdapter"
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

  it("uses the user-stated budget and preferences from context in offline mode", async () => {
    const result = await _test.deterministicMatch({
      sessionId: "ctx", message: "find something",
      context: { budgetDollars: 100, preferredCategories: ["Audio & Sound"], preferredBrands: [], cart: [], viewedProductIds: [], comparedProductIds: [] },
    }, products)
    expect(result.usedProductIds.length).toBeGreaterThan(0)
    for (const id of result.usedProductIds) {
      const product = products.find(item => item.id === id)!
      expect(product.priceCents).toBeLessThanOrEqual(10_000)
      expect(product.category).toBe("Audio & Sound")
    }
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

  it("marks nearest in-stock options as over budget when no in-budget match exists", async () => {
    const res = await _test.deterministicMatch({ sessionId: "t", message: "headphones under $1" }, products)
    const cards = res.blocks.find(block => block.type === "product_cards")
    expect(cards?.type).toBe("product_cards")
    if (cards?.type === "product_cards") expect(Object.values(cards.reasons).some(reason => reason.includes("Above your stated budget"))).toBe(true)
  })
})


describe("real assistant API adapter", () => {
  it("routes the last bounded history and user context to the same-origin API", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ status: "answered", answer: "Catalog-backed answer" }), { status: 200 }))
    const result = await sendMessage({
      sessionId: "s1", message: "find headphones", history: [{ role: "user", content: "previous" }],
      context: { preferredCategories: ["Audio & Sound"], preferredBrands: [], cart: [{ productId: "p1", qty: 1 }], viewedProductIds: [], comparedProductIds: [] },
    }, products, undefined, fetchMock as unknown as typeof fetch)
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(fetchMock.mock.calls[0][0]).toBe("/api/assistant")
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
    expect(body.message).toBe("find headphones")
    expect(body.context.cart).toEqual([{ productId: "p1", qty: 1 }])
    expect(body.context.cart[0]).not.toHaveProperty("priceCents")
    expect(result.source).toBe("ai")
    expect(result.blocks.some(block => block.type === "text" && block.text === "Catalog-backed answer")).toBe(true)
  })

  it("falls back to deterministic catalog suggestions when the API fails", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response("unavailable", { status: 503 }))
    const result = await sendMessage({ sessionId: "s2", message: "headphones" }, products, undefined, fetchMock as unknown as typeof fetch)
    expect(result.source).toBe("offline")
    expect(result.blocks.length).toBeGreaterThan(0)
  })

  it("falls back when the API request times out", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new DOMException("timeout", "TimeoutError"))
    const result = await sendMessage({ sessionId: "s-timeout", message: "headphones" }, products, undefined, fetchMock)
    expect(result.source).toBe("offline")
    expect(result.blocks.length).toBeGreaterThan(0)
  })

  it("propagates an explicit stop signal instead of silently falling back", async () => {
    const controller = new AbortController()
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true })
    }))
    const request = _test.callAssistantApi({ sessionId: "s3", message: "stop me" }, controller.signal, fetchMock as unknown as typeof fetch)
    controller.abort()
    await expect(request).rejects.toMatchObject({ name: "AbortError" })
  })
})
