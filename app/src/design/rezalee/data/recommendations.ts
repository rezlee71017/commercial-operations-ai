import type { MerchantProduct } from "../types"

export type ProductReasonConstraints = {
  budgetCents?: number
  preferredBrand?: string
  productKind?: string
  matchedSpecs?: string[]
}

export function buildProductReasons(product: MerchantProduct, constraints: ProductReasonConstraints): string[] {
  const reasons: string[] = []
  if (constraints.budgetCents !== undefined) {
    reasons.push(product.priceCents <= constraints.budgetCents ? "Within your stated budget" : "Above your stated budget")
  }
  if (constraints.preferredBrand && product.brand.toLowerCase() === constraints.preferredBrand.toLowerCase()) {
    reasons.push(`Matches your preferred brand: ${product.brand}`)
  }
  if (constraints.productKind && product.kind.toLowerCase().includes(constraints.productKind.toLowerCase())) {
    reasons.push(`Matches product type: ${product.kind}`)
  }
  for (const spec of constraints.matchedSpecs ?? []) {
    if (Object.values(product.specs).some(value => value.toLowerCase().includes(spec.toLowerCase()))) {
      reasons.push(`Recorded specification: ${spec.toUpperCase()}`)
    }
  }
  if (product.isSynthetic) reasons.push("Availability is not verified; the server checks it when quoting.")
  else if (product.stock > 0) reasons.push(product.stock <= 5 ? `Limited catalog stock: ${product.stock}` : `In stock: ${product.stock}`)
  if (reasons.length < 2 && product.strengths[0]) reasons.push(product.strengths[0])
  if (reasons.length < 2 && product.limitation) reasons.push(`Trade-off disclosed: ${product.limitation}`)
  return reasons.slice(0, 3)
}

export function findComplementaryProducts<T extends Pick<MerchantProduct, "id" | "stock" | "complementaryWith"> & Partial<Pick<MerchantProduct, "isSynthetic">>>(product: T, catalog: T[]): T[] {
  const recordedIds = new Set(product.complementaryWith)
  return catalog.filter(candidate => candidate.id !== product.id && (candidate.isSynthetic === true || candidate.stock > 0) && recordedIds.has(candidate.id))
}
