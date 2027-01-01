import { expect, it } from "vitest"
import type { MerchantProduct } from "../types"
import { dataQuality } from "./data-quality"

it("lists each gap with the products that have it", () => {
  const base = { id: "a", priceCents: 1000, costCents: 500, specs: { size: "1" }, strengths: ["s"], limitation: "l" } as unknown as MerchantProduct
  const bad = { ...base, id: "b", costCents: 900, specs: {}, strengths: [], limitation: " " } as MerchantProduct
  const checks = dataQuality([base, bad], { minMarginPct: 25 }, p => p.id === "a")
  expect(checks.map(c => c.productIds)).toEqual([["b"], ["b"], ["b"], ["b"], ["b"]])
})
