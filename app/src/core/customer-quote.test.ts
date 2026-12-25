import { describe, expect, it } from "vitest"
import { buildCustomerQuote, CustomerQuoteInput } from "./customer-quote"
import { defaultRules, seedProducts } from "../data/seed-data"

describe("customer bundle quote", () => {
  it("calculates server-side prices with no customer-supplied discount", () => {
    const input = CustomerQuoteInput.parse({ items: [{ productId: "phone-a1", qty: 1 }, { productId: "case-a1", qty: 1 }], budgetCents: 100000 })
    const quote = buildCustomerQuote(input, seedProducts, defaultRules)
    expect(quote.sellerDiscount).toMatchObject({ appliedPct: 0, source: "seller_rules", outcome: "none_offered" })
    expect(quote.totalCents).toBe(quote.subtotalCents)
    expect(quote.status).toBe("validated")
    const ruleIds = quote.checks.map(check => check.rule)
    expect(ruleIds.filter(rule => rule === "products_exist")).toHaveLength(1)
    expect(ruleIds.filter(rule => rule === "stock_available")).toHaveLength(1)
    expect(new Set(ruleIds).size).toBe(ruleIds.length)
    expect(JSON.stringify(quote)).not.toContain("costCents")
    expect(JSON.stringify(quote)).not.toContain("marginPct")
  })

  it("blocks unknown products, insufficient stock and over-budget bundles", () => {
    const unknown = CustomerQuoteInput.parse({ items: [{ productId: "unknown", qty: 1 }] })
    expect(buildCustomerQuote(unknown, seedProducts, defaultRules).status).toBe("blocked")
    const overBudget = CustomerQuoteInput.parse({ items: [{ productId: "phone-a1", qty: 1 }], budgetCents: 1 })
    expect(buildCustomerQuote(overBudget, seedProducts, defaultRules).checks.some(check => check.rule === "within_budget" && !check.passed)).toBe(true)
    const outOfStock = CustomerQuoteInput.parse({ items: [{ productId: "screen-a1", qty: 1 }] })
    expect(buildCustomerQuote(outOfStock, seedProducts, defaultRules).checks.some(check => check.rule === "stock_available" && !check.passed)).toBe(true)
    const cartQuote = CustomerQuoteInput.parse({ purpose: "cart", items: [{ productId: "phone-a1", qty: 1 }] })
    expect(buildCustomerQuote(cartQuote, seedProducts, defaultRules).checks.some(check => check.rule === "min_margin")).toBe(false)
  })

  it("keeps product and stock checks for cart quotes without duplicating bundle checks", () => {
    const missing = buildCustomerQuote(CustomerQuoteInput.parse({ purpose: "cart", items: [{ productId: "unknown", qty: 1 }] }), seedProducts, defaultRules)
    expect(missing.status).toBe("blocked")
    expect(missing.checks.map(check => check.rule)).toEqual(["products_exist", "stock_available"])

    const outOfStock = buildCustomerQuote(CustomerQuoteInput.parse({ purpose: "cart", items: [{ productId: "screen-a1", qty: 1 }] }), seedProducts, defaultRules)
    expect(outOfStock.status).toBe("blocked")
    expect(outOfStock.checks.find(check => check.rule === "stock_available")?.passed).toBe(false)
  })

  it("rejects browser-supplied prices, discounts and stock", () => {
    for (const body of [
      { items: [{ productId: "phone-a1", qty: 1 }], discountPct: 30 },
      { items: [{ productId: "phone-a1", qty: 1, unitPriceCents: 1 }] },
      { items: [{ productId: "phone-a1", qty: 1 }], stock: 999 },
    ]) expect(CustomerQuoteInput.safeParse(body).success).toBe(false)
  })
})


describe("seller-authored bundle discount tiers", () => {
  it("applies only an eligible stored seller tier and respects the maximum cap", () => {
    const rules = {
      ...defaultRules,
      maxDiscountPct: 5,
      bundleDiscountTiers: [{ id: "mixed-two-item", minItemCount: 2, minCategoryCount: 2, discountPct: 10 }],
    };
    const input = CustomerQuoteInput.parse({ items: [{ productId: "phone-a1", qty: 1 }, { productId: "case-a1", qty: 1 }] });
    const quote = buildCustomerQuote(input, seedProducts, rules);
    expect(quote.sellerDiscount).toMatchObject({ appliedPct: 5, outcome: "applied", ruleId: "mixed-two-item" });
    expect(quote.totalCents).toBeLessThan(quote.subtotalCents);
    expect(quote.sellerDiscount.reason).toContain("capped");
  });

  it("does not apply a tier when it would breach the seller minimum margin", () => {
    const rules = {
      ...defaultRules,
      minMarginPct: 90,
      bundleDiscountTiers: [{ id: "mixed-two-item", minItemCount: 2, minCategoryCount: 2, discountPct: 10 }],
    };
    const input = CustomerQuoteInput.parse({ items: [{ productId: "phone-a1", qty: 1 }, { productId: "case-a1", qty: 1 }] });
    const quote = buildCustomerQuote(input, seedProducts, rules);
    expect(quote.sellerDiscount).toMatchObject({ appliedPct: 0, outcome: "blocked_by_margin", ruleId: null });
  });

  it("never applies bundle tiers to a standard cart quote", () => {
    const rules = {
      ...defaultRules,
      bundleDiscountTiers: [{ id: "mixed-two-item", minItemCount: 2, minCategoryCount: 2, discountPct: 10 }],
    };
    const input = CustomerQuoteInput.parse({ purpose: "cart", items: [{ productId: "phone-a1", qty: 1 }, { productId: "case-a1", qty: 1 }] });
    const quote = buildCustomerQuote(input, seedProducts, rules);
    expect(quote.sellerDiscount.appliedPct).toBe(0);
    expect(quote.checks.some(check => check.rule === "min_margin")).toBe(false);
  });
});

describe("shopper baskets", () => {
  it("sells unrelated accessories together and warns instead of blocking", () => {
    const base = [
      { id: "phone", name: "Phone", category: "Phones", priceCents: 50000, costCents: 30000, stock: 5, compatibleWith: [] },
      { id: "charger", name: "Charger", category: "Power", priceCents: 3000, costCents: 1500, stock: 5, compatibleWith: ["phone"] },
      { id: "mouse", name: "Mouse", category: "Desk", priceCents: 4000, costCents: 2000, stock: 5, compatibleWith: [] },
    ]
    const catalog = base.map(product => ({ ...product, isSynthetic: true }))
    const quote = buildCustomerQuote(
      { purpose: "bundle", items: [{ productId: "charger", qty: 2 }, { productId: "mouse", qty: 1 }] },
      catalog, { minMarginPct: 10, maxDiscountPct: 20, bundleDiscountTiers: [{ id: "t", minItemCount: 2, minCategoryCount: 1, discountPct: 10 }] },
    )
    expect(quote.status).toBe("validated")
    expect(quote.totalCents).toBe(10000)
    expect(quote.sellerDiscount.appliedPct).toBe(0)
    expect(quote.checks.find(check => check.rule === "compatibility")?.passed).toBe(false)
  })
})
