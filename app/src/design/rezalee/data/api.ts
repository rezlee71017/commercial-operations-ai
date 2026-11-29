import { products, categories, heroImage, money, compatibility, initialRuns, defaultRules, bundle, creatorBundle, checkProposal, orders } from "./demo"
import type { MerchantProduct, Proposal, PublicProduct } from "../types"

// All UI-facing catalog access is routed through this asynchronous boundary.
export { categories, heroImage, money, compatibility, initialRuns, defaultRules, bundle, creatorBundle, checkProposal, orders }

export async function getProducts(): Promise<MerchantProduct[]> {
  return products.map(product => ({ ...product, specs: { ...product.specs }, strengths: [...product.strengths] }))
}

export async function getProduct(id: string): Promise<MerchantProduct | undefined> {
  const product = products.find(item => item.id === id)
  return product ? { ...product, specs: { ...product.specs }, strengths: [...product.strengths] } : undefined
}

export async function searchProducts(query: string): Promise<MerchantProduct[]> {
  const q = query.trim().toLowerCase()
  const catalog = await getProducts()
  if (!q) return catalog
  return catalog.filter(p => [p.name, p.brand, p.kind, p.category, ...Object.values(p.specs)].join(" ").toLowerCase().includes(q))
}

export async function getInventorySummary() {
  const catalog = await getProducts()
  return catalog.reduce((a, p) => { a.total += 1; a.units += p.stock; a[p.stock === 0 ? "out" : p.stock <= 5 ? "low" : "healthy"] += 1; return a }, { total: 0, units: 0, healthy: 0, low: 0, out: 0 })
}

export type BundleQuote = { items: Array<{ product: PublicProduct; qty: number; unitPriceCents: number; lineTotalCents: number }>; subtotalCents: number; totalCents: number; missingProductIds: string[] }
export async function getBundleQuote(proposal: Proposal, catalog: PublicProduct[]): Promise<BundleQuote> {
  const items: BundleQuote["items"] = []
  const missingProductIds: string[] = []
  const discountFactor = 1 - Math.max(0, Math.min(100, proposal.discountPct)) / 100
  for (const line of proposal.items) {
    const product = catalog.find(item => item.id === line.productId)
    if (!product) missingProductIds.push(line.productId)
    else {
      const unitPriceCents = Math.round(product.priceCents * discountFactor)
      items.push({ product, qty: line.qty, unitPriceCents, lineTotalCents: unitPriceCents * line.qty })
    }
  }
  const subtotalCents = items.reduce((sum, line) => sum + line.product.priceCents * line.qty, 0)
  const totalCents = items.reduce((sum, line) => sum + line.lineTotalCents, 0)
  return { items, subtotalCents, totalCents, missingProductIds }
}

export async function getCartTotal(lines: Array<{ qty: number; unitPriceCents: number }>): Promise<number> {
  return lines.reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0)
}

export type ComparisonSummary = { lowestPriceCents: number; lowestProductId: string; priceDeltaCentsByProductId: Record<string, number> }
export async function getComparisonSummary(catalog: PublicProduct[]): Promise<ComparisonSummary | null> {
  if (!catalog.length) return null
  const lowest = catalog.reduce((best, product) => product.priceCents < best.priceCents ? product : best)
  return { lowestPriceCents: lowest.priceCents, lowestProductId: lowest.id, priceDeltaCentsByProductId: Object.fromEntries(catalog.map(product => [product.id, product.priceCents - lowest.priceCents])) }
}
