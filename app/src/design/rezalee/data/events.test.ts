import { afterEach, describe, expect, it, vi } from "vitest"
import { clearTrackedEvents, getTrackedEvents, trackEvent } from "./events"

describe("commerce event tracking", () => {
  afterEach(() => { clearTrackedEvents(); vi.unstubAllGlobals() })

  it("normalizes view/search/cart/compare/bundle/checkout/AI events into one versioned stream", () => {
    const values = new Map<string, string>()
    vi.stubGlobal("window", { localStorage: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key) } })
    trackEvent({ type: "view_product", productId: "a1" })
    trackEvent({ type: "search", query: "headphones under 100" })
    trackEvent({ type: "add_to_cart", productId: "a2" })
    trackEvent({ type: "compare", productId: "a2" })
    trackEvent({ type: "bundle" })
    trackEvent({ type: "checkout" })
    trackEvent({ type: "ai_query", query: "home office for video calls" })
    const events = getTrackedEvents()
    expect(events.map(event => event.type)).toEqual(["view", "search", "add_to_cart", "compare", "bundle", "checkout", "ai_query"])
    expect(events.every(event => event.isSynthetic === false)).toBe(true)
    expect(JSON.parse(values.get("rezalee.data.v1.events") ?? "{}").version).toBe(1)
  })

  it("clears the local event stream without throwing when storage is unavailable", () => {
    vi.stubGlobal("window", undefined)
    trackEvent({ type: "no_result", query: "no such item" })
    expect(getTrackedEvents()).toHaveLength(1)
    clearTrackedEvents()
    expect(getTrackedEvents()).toHaveLength(0)
  })
})
