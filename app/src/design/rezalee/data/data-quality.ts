import type { MerchantProduct, Rules } from "../types"

export type QualityCheck = { id: string; label: string; why: string; productIds: string[] }

/** Catalog gaps a seller can act on. Each is a plain test on the product record. */
export function dataQuality(products: MerchantProduct[], rules: Pick<Rules, "minMarginPct">, hasImage: (p: MerchantProduct) => boolean = p => Boolean(p.imageUrl) && !p.imageUrl.includes("/products/fallback/")): QualityCheck[] {
  const check = (id: string, label: string, why: string, failing: (p: MerchantProduct) => boolean): QualityCheck => ({ id, label, why, productIds: products.filter(failing).map(p => p.id) })
  return [
    check("image", "No product photo", "Shoppers see a category drawing instead.", p => !hasImage(p)),
    check("specs", "No specifications", "Comparison and compatibility answers have nothing to use.", p => !Object.keys(p.specs ?? {}).length),
    check("strengths", "No strengths listed", "Recommendations cannot explain why to choose it.", p => !p.strengths?.length),
    check("limitation", "No limitation listed", "Shoppers cannot see the trade-off.", p => !p.limitation?.trim()),
    check("margin", "Below minimum margin", `The list price keeps less than ${rules.minMarginPct}% margin.`, p => p.priceCents <= 0 || ((p.priceCents - p.costCents) / p.priceCents) * 100 < rules.minMarginPct),
  ]
}
