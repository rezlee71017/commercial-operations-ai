import { describe, expect, it } from "vitest"
import { customerRuleLabel } from "./quote-labels"

describe("customer-facing validation labels", () => {
  it.each([
    ["products_exist", "Products in catalog"],
    ["stock_available", "Stock available"],
    ["min_margin", "Seller margin policy"],
    ["within_budget", "Within your budget"],
  ] as const)("maps internal rule %s to a readable label", (rule, label) => {
    expect(customerRuleLabel(rule)).toBe(label)
  })
})
