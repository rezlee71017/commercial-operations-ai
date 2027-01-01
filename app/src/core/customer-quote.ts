import { z } from "zod"
import { applyOffers, type Offer } from "./offers"
import { evaluateProposal } from "./policy"
import type { Product, Rules } from "./types"

export const CustomerQuoteInput = z.object({
  items: z.array(z.object({
    productId: z.string().min(1).max(64).regex(/^[A-Za-z0-9._:-]+$/),
    qty: z.number().int().min(1).max(99),
  }).strict()).min(1).max(20),
  budgetCents: z.number().int().min(1).max(100_000_000).optional(),
  purpose: z.enum(["cart", "bundle"]).default("bundle"),
}).strict()

export type CustomerQuoteInput = z.infer<typeof CustomerQuoteInput>

export type CustomerQuote = {
  status: "validated" | "blocked"
  items: Array<{ productId: string; qty: number; unitPriceCents: number; lineTotalCents: number }>
  subtotalCents: number
  totalCents: number
  missingProductIds: string[]
  budgetCents?: number
  checks: Array<{ rule: string; passed: boolean; detail: string }>
  sellerDiscount: {
    appliedPct: number
    maxAllowedPct: number
    source: "seller_rules"
    outcome: "applied" | "none_offered" | "blocked_by_margin" | "blocked_by_cap"
    ruleId: string | null
    reason: string
  }
}

function eligibleTier(input: CustomerQuoteInput, catalog: Product[], rules: Rules) {
  if (input.purpose !== "bundle") return null
  const byId = new Map(catalog.map(product => [product.id, product]))
  const selected = input.items.map(item => byId.get(item.productId)).filter((item): item is Product => Boolean(item))
  const distinctItems = new Set(input.items.map(item => item.productId)).size
  const distinctCategories = new Set(selected.map(item => item.category)).size
  return (rules.bundleDiscountTiers ?? [])
    .filter(tier => distinctItems >= tier.minItemCount && distinctCategories >= tier.minCategoryCount)
    .sort((a, b) => b.discountPct - a.discountPct || b.minItemCount - a.minItemCount)[0] ?? null
}

/** Server-only quote. Only seller-authored, stored tiers can create a discount. */
export function buildCustomerQuote(input: CustomerQuoteInput, catalog: Product[], rules: Rules, offers: Offer[] = []): CustomerQuote {
  const byId = new Map(catalog.map(product => [product.id, product]))
  const requestedIds = input.items.map(item => item.productId)
  const missingProductIds = [...new Set(requestedIds.filter(id => !byId.has(id)))]
  const requestedById = new Map<string, number>()
  for (const line of input.items) requestedById.set(line.productId, (requestedById.get(line.productId) ?? 0) + line.qty)
  const cartStockOk = [...requestedById].every(([productId, qty]) => (byId.get(productId)?.stock ?? 0) >= qty)
  const tier = eligibleTier(input, catalog, rules)
  const cappedPct = tier ? Math.min(tier.discountPct, rules.maxDiscountPct) : 0
  let appliedPct = 0
  let outcome: CustomerQuote["sellerDiscount"]["outcome"] = "none_offered"
  let reason = input.purpose === "cart"
    ? "No bundle discount applies to a standard cart quote."
    : "No configured seller discount tier matches this bundle."
  let evaluation = input.purpose === "bundle"
    ? evaluateProposal({ items: input.items, discountPct: 0, budgetCents: input.budgetCents }, catalog, rules)
    : null

  if (tier && tier.discountPct > 0) {
    if (rules.maxDiscountPct <= 0) {
      outcome = "blocked_by_cap"
      reason = `Seller rule ${tier.id} matched, but the current maximum discount cap is 0%.`
    } else {
      const candidate = evaluateProposal({ items: input.items, discountPct: cappedPct, budgetCents: input.budgetCents }, catalog, rules)
      const marginCheck = candidate.results.find(check => check.rule === "min_margin")
      if (marginCheck?.passed) {
        appliedPct = cappedPct
        evaluation = candidate
        outcome = "applied"
        reason = `Seller rule ${tier.id} applied ${cappedPct}% (configured ${tier.discountPct}%, capped by the current seller maximum of ${rules.maxDiscountPct}%).`
      } else {
        outcome = "blocked_by_margin"
        reason = `Seller rule ${tier.id} matched, but the discount would breach the minimum seller margin of ${rules.minMarginPct}%. No discount was applied.`
      }
    }
  }

  const items = input.items.flatMap(line => {
    const product = byId.get(line.productId)
    if (!product) return []
    return [{ productId: product.id, qty: line.qty, unitPriceCents: product.priceCents, lineTotalCents: product.priceCents * line.qty }]
  })
  const checks = evaluation ? evaluation.results.map(result => ({
    rule: result.rule,
    passed: result.passed && missingProductIds.length === 0,
    detail: result.rule === "discount_limit"
      ? "Only a configured seller rule may apply a discount; customer-entered discounts are not accepted."
      : result.rule === "min_margin"
        ? result.passed ? "Seller minimum-margin rule passed." : "Seller minimum-margin rule blocks this quote."
        : result.rule === "within_budget"
          ? result.passed ? "The server-calculated total is within the stated budget." : "The server-calculated total exceeds the stated budget."
          : result.detail,
  })) : [
    { rule: "products_exist", passed: missingProductIds.length === 0, detail: missingProductIds.length ? "One or more products are no longer in the catalog." : "All products exist in the current catalog." },
    { rule: "stock_available", passed: cartStockOk, detail: cartStockOk ? "All requested quantities are available." : "One or more requested quantities exceed current stock." },
  ]
  // Compatibility is advice for a shopper's own basket, never a reason to refuse the sale.
  // It does cancel a bundle discount, because seller tiers are meant for setups that work together.
  const compatible = checks.every(check => check.rule !== "compatibility" || check.passed)
  if (!compatible && appliedPct > 0) {
    appliedPct = 0
    outcome = "none_offered"
    reason = "No bundle discount: some items in this basket are not listed as compatible with each other."
  }
  const subtotalCents = evaluation?.subtotalCents ?? items.reduce((sum, item) => sum + item.lineTotalCents, 0)
  let totalCents = appliedPct > 0 ? evaluation?.totalCents ?? subtotalCents : subtotalCents
  // Seller-approved offers apply to their own items only; the shopper gets whichever saving is larger.
  const offered = applyOffers(input.items, offers, id => byId.get(id)?.priceCents)
  let ruleId = appliedPct > 0 ? tier?.id ?? null : null
  if (offered.savedCents > subtotalCents - totalCents) {
    totalCents = subtotalCents - offered.savedCents
    appliedPct = Math.round((offered.savedCents / subtotalCents) * 10000) / 100
    outcome = "applied"
    ruleId = offered.applied[0].id
    reason = `Seller offer applied: ${offered.applied.map(o => o.name).join(", ")}.`
  }
  // Compatibility is advice, and the margin rule limits discounts only: a sale at the listed price is never refused.
  const advisory = (rule: string) => rule === "compatibility" || (rule === "min_margin" && appliedPct === 0)
  return {
    status: checks.every(check => check.passed || advisory(check.rule)) ? "validated" : "blocked",
    items,
    subtotalCents,
    totalCents,
    missingProductIds,
    ...(input.budgetCents !== undefined ? { budgetCents: input.budgetCents } : {}),
    checks,
    sellerDiscount: { appliedPct, maxAllowedPct: rules.maxDiscountPct, source: "seller_rules", outcome, ruleId, reason },
  }
}
