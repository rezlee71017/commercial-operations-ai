// Bulk pricing. Buyers see published volume tiers; only the seller sees cost and margin.
import type { MerchantProduct, Rules } from "../types"

export const BULK_TIERS = [{ minUnits: 5, pct: 4 }, { minUnits: 10, pct: 7 }, { minUnits: 25, pct: 10 }, { minUnits: 50, pct: 12 }]
export type Lines = Array<{ product: MerchantProduct; qty: number }>

export function bulkEstimate(lines: Lines) {
  const units = lines.reduce((sum, l) => sum + l.qty, 0)
  const listCents = lines.reduce((sum, l) => sum + l.product.priceCents * l.qty, 0)
  const tier = [...BULK_TIERS].reverse().find(t => units >= t.minUnits)
  const next = BULK_TIERS.find(t => units < t.minUnits)
  const pct = tier?.pct ?? 0
  return { units, listCents, pct, totalCents: Math.round(listCents * (100 - pct) / 100), next: next ? { pct: next.pct, unitsAway: next.minUnits - units } : null }
}

export function marginAt(lines: Lines, pct: number) {
  const revenue = lines.reduce((sum, l) => sum + l.product.priceCents * l.qty, 0) * (100 - pct) / 100
  const cost = lines.reduce((sum, l) => sum + l.product.costCents * l.qty, 0)
  return revenue > 0 ? (revenue - cost) / revenue * 100 : 0
}

/** Largest whole discount that respects both the margin floor and the discount cap. */
export function maxSafePct(lines: Lines, rules: Rules) {
  for (let pct = Math.floor(rules.maxDiscountPct); pct > 0; pct--) if (marginAt(lines, pct) >= rules.minMarginPct) return pct
  return 0
}
