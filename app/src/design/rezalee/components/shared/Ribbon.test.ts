import { expect, it } from "vitest"
import { ribbonTier } from "./Ribbon"

it("grows with the discount and shows nothing without one", () => {
  expect([0, 0.5, Number.NaN, 1, 14, 15, 29, 30, 60].map(ribbonTier)).toEqual(["none", "none", "none", "small", "small", "medium", "medium", "large", "large"])
})
