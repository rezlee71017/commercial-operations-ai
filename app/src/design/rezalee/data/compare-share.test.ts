import { describe, expect, it } from "vitest"
import { buildCompareShareUrl } from "./compare-share"

describe("compare share links", () => {
  it("creates a link containing only unique valid catalog identifiers", () => {
    const result = buildCompareShareUrl("https://store.example/?ai=true", ["phone-a1", "phone-a1", "phone-b2", "bad id"])
    expect(result).toBe("https://store.example/?compare=phone-a1%2Cphone-b2")
  })

  it("requires at least two valid product identifiers", () => {
    expect(buildCompareShareUrl("https://store.example/", ["one"])).toBeNull()
  })
})
