import { products, categories, heroImage, money, compatibility, defaultRules, bundle, creatorBundle, checkProposal, orders } from "./demo"
import type { Compatibility, MerchantProduct, Proposal, PublicProduct } from "../types"
import { productFallback, productImage } from "./productImages"

// All UI-facing catalog access is routed through this asynchronous boundary.
export { categories, heroImage, money, compatibility, defaultRules, bundle, creatorBundle, checkProposal, orders }

// ---- Catalog: GET /api/products, with the local synthetic catalog as a safe fallback ----

export type CatalogSource = "api" | "local"
let source: CatalogSource = "local"
// Which source the last catalog load used. Useful for choosing a truthful source disclosure.
export const getCatalogSource = (): CatalogSource => source

const CACHE_MS = 10_000
const TIMEOUT_MS = 20_000 // the first request after a server start also prepares the database

const copy = (p: MerchantProduct): MerchantProduct => ({ ...p, specs: { ...p.specs }, strengths: [...p.strengths] })

export function deriveDynamicProductClaims(product: MerchantProduct): MerchantProduct {
  const priceClaim = /(?:within a \$150 budget|(?:at or below|above the \$150 reference price))/i
  const hasReferencePriceClaim = product.strengths.some(value => priceClaim.test(value))
  const strengths = product.strengths.filter(value => !priceClaim.test(value) && !(product.isSynthetic && /(?:out of stock|limited stock|in stock|units? available)/i.test(value)))
  if (hasReferencePriceClaim) strengths.push(product.priceCents <= 15_000 ? "At or below the $150 reference price" : "Above the $150 reference price")

  const generatedLimitation = /^(?:out of stock(?:; above the \$150 reference price)?|above the \$150 reference price|no recorded limitation)$/i.test(product.limitation)
  const legacyLimitation = /out of stock; above \$150/i.test(product.limitation)
  const hadPriceLimitation = /above the \$150 reference price|above \$150/i.test(product.limitation) || hasReferencePriceClaim
  if (product.isSynthetic) {
    const retained = product.limitation.split(/[;·]/).map(value => value.trim()).filter(value => value && !/(?:out of stock|limited stock|in stock|units? available|above the \$150 reference price|above \$150)/i.test(value))
    if (product.priceCents > 15_000 && hadPriceLimitation) retained.push("Above the $150 reference price")
    return { ...product, strengths, limitation: retained.join(" · ") || "No recorded limitation" }
  }
  const limitation = generatedLimitation || legacyLimitation
    ? [product.stock <= 0 ? "Out of stock" : "", product.priceCents > 15_000 ? "Above the $150 reference price" : ""].filter(Boolean).join("; ") || "No recorded limitation"
    : product.stock <= 0 && !/out of stock/i.test(product.limitation)
      ? `Out of stock · ${product.limitation || "No additional limitation recorded"}`
      : product.stock > 0 && /^out of stock$/i.test(product.limitation)
        ? "No recorded limitation"
        : product.limitation
  return { ...product, strengths, limitation }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === "string")

// Turns the public API response into the shapes the UI uses. Returns null for anything unexpected,
// so a bad response falls back to the local catalog instead of breaking the page.
// costCents is NOT in the public API. For now it comes from the local local catalog by product id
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
    out.push(deriveDynamicProductClaims({
      id, name, brand, category, kind, priceCents, costCents, stock, imageUrl: productImage(id) ?? (imageUrl.startsWith("/products/kinds/") ? imageUrl : imageUrl.startsWith("/products/") ? productFallback(category) : imageUrl),
      isSynthetic: raw.isSynthetic === true,
      specs: specs as Record<string, string>,
      strengths, limitation, compatibleWith,
      complementaryWith: compatibleWith,
      compatibility: compat,
    }))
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
  source = "local"
  if (typeof window !== "undefined") console.warn("Rezalee: /api/products is unavailable; using the local catalog fallback.")
  return products.map(product => deriveDynamicProductClaims(copy(product)))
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

export type BundleQuotePolicy = {
  status: "validated" | "blocked" | "demo" | "unavailable"
  appliedDiscountPct: number
  maxAllowedDiscountPct: number | null
  outcome: string
  checks: Array<{ rule: string; passed: boolean; detail: string }>
}
export type BundleQuote = {
  items: Array<{ product: PublicProduct; qty: number; unitPriceCents: number; lineTotalCents: number }>
  subtotalCents: number
  totalCents: number
  missingProductIds: string[]
  policy: BundleQuotePolicy
}

export async function getBundleQuote(proposal: Proposal, catalog: PublicProduct[], budgetCents?: number, purpose: "cart" | "bundle" = "bundle"): Promise<BundleQuote> {
  try {
    const response = await fetch("/api/customer/bundle-quote", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        items: proposal.items.map(item => ({ productId: item.productId, qty: item.qty })),
        purpose,
        ...(budgetCents !== undefined ? { budgetCents } : {}),
      }),
    })
    if (response.ok) {
      const data: unknown = await response.json()
      if (typeof data === "object" && data !== null && !Array.isArray(data)) {
        const result = data as Record<string, unknown>
        const rawItems = Array.isArray(result.items) ? result.items : []
        const items = rawItems.flatMap(raw => {
          if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return []
          const line = raw as Record<string, unknown>
          const product = catalog.find(item => item.id === line.productId)
          if (!product || !Number.isInteger(line.qty) || !Number.isInteger(line.unitPriceCents) || !Number.isInteger(line.lineTotalCents)) return []
          return [{ product, qty: Number(line.qty), unitPriceCents: Number(line.unitPriceCents), lineTotalCents: Number(line.lineTotalCents) }]
        })
        const rawPolicy = typeof result.sellerDiscount === "object" && result.sellerDiscount !== null ? result.sellerDiscount as Record<string, unknown> : {}
        const checksByRule = new Map<string, { rule: string; passed: boolean; detail: string }>()
        if (Array.isArray(result.checks)) for (const raw of result.checks) {
          if (typeof raw !== "object" || raw === null || Array.isArray(raw)) continue
          const check = raw as Record<string, unknown>
          if (typeof check.rule !== "string" || typeof check.passed !== "boolean" || typeof check.detail !== "string") continue
          const key = check.rule.trim().toLowerCase().replace(/[\s-]+/g, "_")
          if (!key) continue
          const labels: Record<string, string> = { products_exist: "Products exist", stock_available: "Stock available", margin: "Commercial margin", max_discount: "Maximum discount", compatibility: "Compatibility" }
          const previous = checksByRule.get(key)
          checksByRule.set(key, {
            rule: labels[key] ?? check.rule,
            passed: previous ? previous.passed && check.passed : check.passed,
            detail: previous && previous.detail !== check.detail ? `${previous.detail} ${check.detail}` : check.detail,
          })
        }
        const checks = [...checksByRule.values()]
        const status = result.status === "validated" || result.status === "blocked" ? result.status : "unavailable"
        const missingProductIds = Array.isArray(result.missingProductIds) ? result.missingProductIds.filter((id): id is string => typeof id === "string") : []
        const mappedIds = new Set(items.map(item => item.product.id))
        for (const raw of rawItems) {
          if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
            const productId = (raw as Record<string, unknown>).productId
            if (typeof productId === "string" && !mappedIds.has(productId) && !missingProductIds.includes(productId)) missingProductIds.push(productId)
          }
        }
        const maxAllowedDiscountPct = typeof rawPolicy.maxAllowedPct === "number" ? rawPolicy.maxAllowedPct : null
        if (Number.isInteger(result.subtotalCents) && Number.isInteger(result.totalCents)) {
          return {
            items,
            subtotalCents: Number(result.subtotalCents),
            totalCents: Number(result.totalCents),
            missingProductIds,
            policy: {
              status: missingProductIds.length ? "blocked" : status,
              appliedDiscountPct: typeof rawPolicy.appliedPct === "number" ? rawPolicy.appliedPct : 0,
              maxAllowedDiscountPct,
              outcome: typeof rawPolicy.reason === "string" ? rawPolicy.reason : typeof rawPolicy.outcome === "string" ? rawPolicy.outcome : "Seller policy response unavailable.",
              checks,
            },
          }
        }
      }
    }
  } catch {
    // Synthetic local catalog remains usable offline, but it is never presented as a server-validated quote.
  }

  const items: BundleQuote["items"] = []
  const missingProductIds: string[] = []
  for (const line of proposal.items) {
    const product = catalog.find(item => item.id === line.productId)
    if (!product) missingProductIds.push(line.productId)
    else items.push({ product, qty: line.qty, unitPriceCents: product.priceCents, lineTotalCents: product.priceCents * line.qty })
  }
  const subtotalCents = items.reduce((sum, line) => sum + line.product.priceCents * line.qty, 0)
  const totalCents = items.reduce((sum, line) => sum + line.lineTotalCents, 0)
  const isSynthetic = catalog.length > 0 && catalog.every(product => product.isSynthetic)
  return {
    items,
    subtotalCents,
    totalCents,
    missingProductIds,
    policy: {
      status: isSynthetic ? "demo" : "unavailable",
      appliedDiscountPct: 0,
      maxAllowedDiscountPct: null,
      outcome: isSynthetic ? "Local quote preview · no discount applied · server rules unavailable." : "Server-side seller rules are unavailable; this quote cannot be approved.",
      checks: [],
    },
  }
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

export type SellerRules = { minMarginPct: number; maxDiscountPct: number; bundleDiscountTiers?: Array<{ id: string; minItemCount: number; minCategoryCount: number; discountPct: number }> }

export async function fetchRules(): Promise<SellerRules | null> {
  try {
    const res = await fetch("/api/operator/rules", { headers: { Accept: "application/json" } })
    if (!res.ok) return null
    const b = await res.json()
    if (!isRecord(b) || typeof b.minMarginPct !== "number" || typeof b.maxDiscountPct !== "number") return null
    const bundleDiscountTiers = Array.isArray(b.bundleDiscountTiers) ? b.bundleDiscountTiers.flatMap(raw => {
      if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.minItemCount !== "number" || !Number.isInteger(raw.minItemCount) || typeof raw.minCategoryCount !== "number" || !Number.isInteger(raw.minCategoryCount) || typeof raw.discountPct !== "number" || !Number.isFinite(raw.discountPct)) return []
      return [{ id: raw.id, minItemCount: Number(raw.minItemCount), minCategoryCount: Number(raw.minCategoryCount), discountPct: raw.discountPct }]
    }) : undefined
    return { minMarginPct: b.minMarginPct, maxDiscountPct: b.maxDiscountPct, ...(bundleDiscountTiers ? { bundleDiscountTiers } : {}) }
  } catch {
    return null
  }
}

export async function saveRulesRemote(rules: SellerRules): Promise<boolean> {
  if (source !== "api") return false
  try {
    const res = await fetch("/api/operator/rules", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ minMarginPct: rules.minMarginPct, maxDiscountPct: rules.maxDiscountPct, ...(rules.bundleDiscountTiers ? { bundleDiscountTiers: rules.bundleDiscountTiers } : {}) }),
    })
    return res.ok
  } catch {
    return false
  }
}