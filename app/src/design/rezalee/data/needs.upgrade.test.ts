import { describe, expect, it } from "vitest"
import products from "../../../data/products.json"
import type { PublicProduct } from "../types"
import { upgradeOptions } from "./needs"

describe("upgrade finder", () => {
  it("never offers a different PC part as an upgrade", () => {
    const list = products as unknown as PublicProduct[]
    const drive = list.find(p => p.id === "pc1")!
    expect(upgradeOptions("pc1", list, 20).every(u => u.product.specs.Part === drive.specs.Part)).toBe(true)
  })
})
