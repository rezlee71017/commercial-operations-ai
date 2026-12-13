import { describe, expect, it } from "vitest"
import { toggleCompareIds } from "./compare"

describe("cross-category comparison selection", () => {
  it("allows different product families and caps the shortlist at four", () => {
    const mixed = toggleCompareIds(["phone-1"], "laptop-1")
    expect(mixed).toEqual(["phone-1", "laptop-1"])
    expect(toggleCompareIds(mixed, "monitor-1")).toEqual(["phone-1", "laptop-1", "monitor-1"])
    expect(toggleCompareIds(["a", "b", "c", "d"], "e")).toEqual(["a", "b", "c", "d"])
  })

  it("removes a selected product without disturbing the remaining order", () => {
    expect(toggleCompareIds(["phone-1", "laptop-1", "monitor-1"], "laptop-1")).toEqual(["phone-1", "monitor-1"])
  })
})
