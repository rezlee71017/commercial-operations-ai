import { describe, expect, it, beforeEach } from "vitest"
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
