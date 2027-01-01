import { describe, expect, it } from "vitest"
import { nextBestProducts } from "./crm"

describe("next best products", () => {
  it("suggests linked in-stock products the customer does not own", () => {
    const products = [
      { id: "laptop", stock: 1, compatibleWith: ["dock", "bag"] },
      { id: "dock", stock: 3 },
      { id: "bag", stock: 0 },
      { id: "cable", stock: 5, compatibleWith: ["laptop"] },
      { id: "other", stock: 9 },
    ]
    expect(nextBestProducts({ bought: { laptop: 1 } }, products).map(p => p.id)).toEqual(["cable", "dock"])
  })
})
