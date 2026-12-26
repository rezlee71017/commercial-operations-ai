import { describe, expect, it } from "vitest"
import raw from "./intent-model.json"
import { classifyIntent, probabilities } from "./intent-model"

describe("trained intent model", () => {
  it("matches the probabilities computed in Python", () => {
    probabilities(raw.parity.text).forEach((p, i) => expect(p).toBeCloseTo(raw.parity.probabilities[i], 2))
  })
  it("understands phrasings outside the command rules", () => {
    expect(classifyIntent("sanity check the stuff in my basket").label).toBe("review_cart")
    expect(classifyIntent("message me if this headset price falls").label).toBe("watch")
    expect(classifyIntent("what do you know about me").label).toBe("show_memory")
  })
})
