import { products, categories, heroImage, money, compatibility, initialRuns, defaultRules, bundle, creatorBundle, checkProposal, orders } from "./demo"
import type { Compatibility, MerchantProduct, Proposal, PublicProduct } from "../types"
import { productImage } from "./productImages"

// All UI-facing catalog access is routed through this asynchronous boundary.
export { categories, heroImage, money, compatibility, initialRuns, defaultRules, bundle, creatorBundle, checkProposal, orders }

// ---- Catalog: GET /api/products, with the local synthetic catalog as a safe fallback ----

export type CatalogSource = "api" | "demo"
let source: CatalogSource = "demo"
// Which source the last catalog load used. Useful for checks and for a future "demo data" badge.
export const getCatalogSource = (): CatalogSource => source

const CACHE_MS = 10_000
const TIMEOUT_MS = 20_000 // the first request after a server start also prepares the database

const copy = (p: MerchantProduct): MerchantProduct => ({ ...p, specs: { ...p.specs }, strengths: [...p.strengths] })
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === "string")

// Turns the public API response into the shapes the UI uses. Returns null for anything unexpected,
// so a bad response falls back to the local catalog instead of breaking the page.
// costCents is NOT in the public API. For now it comes from the local demo catalog by product id
// (same values the database was seeded with). The merchant endpoints will replace this.
export function mapApiProducts(payload: unknown, costById: Map<string, number>): MerchantProduct[] | null {
  if (!isRecord(payload) || !Array.isArray(payload.products) || payload.products.length === 0) return null
  const out: MerchantProduct[] = []
  for (const raw of payload.products) {
    if (!isRecord(raw)) return null
    const { id, name, brand, category, kind, priceCents, stock, imageUrl, limitation, specs, strengths } = raw
    if (typeof id !== "string" || typeof name !== "string" || typeof brand !== "string" || typeof category !== "string") return null
    if (typeof kind !== "string" || typeof imageUrl !== "string" || typeof limitation !== "string") return null
    if (typeof priceCents !== "number" || !Number.isInteger(priceCents) || typeof stock !== "number" || !Number.isInteger(stock)) return null
    if (!isRecord(specs) || !Object.values(specs).every(v => typeof v === "string") || !isStrings(strengths)) return null
    const compatibleWith = raw.compatibleWith === undefined ? [] : raw.compatibleWith
    if (!isStrings(compatibleWith)) return null
    const costCents = costById.get(id)
    if (costCents === undefined) return null
    const compat: Record<string, Compatibility> = {}
    for (const c of compatibleWith) compat[c] = "confirmed"
    out.push({
      id, name, brand, category, kind, priceCents, costCents, stock, imageUrl: productImage(id) ?? imageUrl,
      isSynthetic: raw.isSynthetic === true,
      specs: specs as Record<string, string>,
      strengths, limitation, compatibleWith,
      complementaryWith: compatibleWith,
      compatibility: compat,
    })
  }
  return out
}

async function loadFromApi(): Promise<MerchantProduct[] | null> {
  if (typeof window === "undefined") return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch("/api/products", { signal: controller.signal, headers: { Accept: "application/json" } })
    if (!res.ok) return null
    return mapApiProducts(await res.json(), new Map(products.map(p => [p.id, p.costCents])))
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function fetchCatalog(): Promise<MerchantProduct[]> {
  const remote = await loadFromApi()
  if (remote) {
    source = "api"
    return remote
  }
  source = "demo"
  if (typeof window !== "undefined") console.warn("REZLEE: /api/products is unavailable, showing the local synthetic catalog.")
  return products.map(copy)
}

let cache: { at: number; promise: Promise<MerchantProduct[]> } | null = null
export function resetCatalogCache() { cache = null }

export function getProducts(): Promise<MerchantProduct[]> {
  if (!cache || Date.now() - cache.at >= CACHE_MS) cache = { at: Date.now(), promise: fetchCatalog() }
  return cache.promise.then(list => list.map(copy))
}

export async function getProduct(id: string): Promise<MerchantProduct | undefined> {
  return (await getProducts()).find(item => item.id === id)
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

// ---- Merchant writes: operator endpoints. Only used while the catalog came from the database. ----

export type SaveResult = { ok: true } | { ok: false; error: string }

export async function saveProduct(id: string, priceCents: number, stock: number): Promise<SaveResult> {
  try {
    const res = await fetch(`/api/operator/inventory/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ priceCents, stock }),
    })
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      return { ok: false, error: isRecord(body) && typeof body.error === "string" ? body.error : `Save failed (${res.status})` }
    }
    resetCatalogCache()
    return { ok: true }
  } catch {
    return { ok: false, error: "Could not reach the server. Nothing was saved." }
  }
}

export async function fetchRules(): Promise<{ minMarginPct: number; maxDiscountPct: number } | null> {
  try {
    const res = await fetch("/api/operator/rules", { headers: { Accept: "application/json" } })
    if (!res.ok) return null
    const b = await res.json()
    if (!isRecord(b) || typeof b.minMarginPct !== "number" || typeof b.maxDiscountPct !== "number") return null
    return { minMarginPct: b.minMarginPct, maxDiscountPct: b.maxDiscountPct }
  } catch {
    return null
  }
}

export async function saveRulesRemote(rules: { minMarginPct: number; maxDiscountPct: number }): Promise<boolean> {
  if (source !== "api") return false
  try {
    const res = await fetch("/api/operator/rules", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ minMarginPct: rules.minMarginPct, maxDiscountPct: rules.maxDiscountPct }),
    })
    return res.ok
  } catch {
    return false
  }
}