import { describe, expect, it } from "vitest"
import { comparableSpecKeys, toggleCompareIds } from "./compare"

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

  it("shows all comparable rows in all-specs mode and only varying values in differences mode", () => {
    const products = [
      { category: "Audio", specs: { Bluetooth: "5.3", Weight: "220 g", Battery: "30 h" } },
      { category: "Audio", specs: { Bluetooth: "5.3", Weight: "240 g", Battery: "30 h" } },
    ]
    expect(comparableSpecKeys(products, false)).toEqual(["Bluetooth", "Weight", "Battery"])
    expect(comparableSpecKeys(products, true)).toEqual(["Weight"])
  })

  it("limits cross-category comparison to shared recorded specifications", () => {
    const products: Array<{ category: string; specs: Record<string, string> }> = [
      { category: "Audio", specs: { Bluetooth: "5.3", Weight: "220 g", ANC: "Yes" } },
      { category: "Mobile", specs: { Bluetooth: "5.4", Weight: "180 g", Camera: "48 MP" } },
    ]
    expect(comparableSpecKeys(products, false)).toEqual(["Bluetooth", "Weight"])
    expect(comparableSpecKeys(products, true)).toEqual(["Bluetooth", "Weight"])
  })
})
