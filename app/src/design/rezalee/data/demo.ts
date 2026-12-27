import type { MerchantProduct, Proposal, Rules, RuleCheck, PublicProduct } from "../types"
import { productImage } from "./productImages"
import { rezleeCategories, rezleeProducts } from "../../../data/rezlee-catalog"

export const photo = (id: string, width = 900) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`
export const heroImage = "/products/a1.webp"

const categoryFallbacks: Record<string, string> = {
  "Audio & Sound": "/products/fallback/audio-sound.svg", "Mobile & Power": "/products/fallback/mobile-power.svg",
  "Computing & Workspace": "/products/fallback/computing-workspace.svg", "Smart Home & Security": "/products/fallback/smart-home.svg",
  "Automotive Gadgets": "/products/fallback/automotive.svg", "Travel & Portable Tech": "/products/fallback/travel.svg",
  "Creator & Photography": "/products/fallback/creator.svg", Wearables: "/products/fallback/wearables.svg",
  "Networking & Storage": "/products/fallback/networking.svg", Phones: "/products/fallback/phones.svg",
  Tablets: "/products/fallback/tablets.svg", Laptops: "/products/fallback/laptops.svg",
}

export const categories = rezleeCategories

// Offline copy of the same records the database is seeded from, so the two cannot drift.
export const products: MerchantProduct[] = rezleeProducts.map(({ compatibleWith, ...p }) => ({
  ...p,
  specs: { ...p.specs },
  imageUrl: productImage(p.id) ?? (p.imageUrl || categoryFallbacks[p.category]),
  isSynthetic: true,
  compatibleWith,
  complementaryWith: compatibleWith,
  compatibility: Object.fromEntries(compatibleWith.map(id => [id, "confirmed" as const])),
}))

export const defaultRules: Rules = { minMarginPct: 20, maxDiscountPct: 15 }

export const bundle: Proposal = {
  id: "desk",
  name: "Remote work essentials",
  items: [{ productId: "w1", qty: 1 }, { productId: "w2", qty: 1 }, { productId: "w3", qty: 1 }],
  discountPct: 10,
  explanation: "A compact keyboard, a wireless mouse, and a USB-C hub. All three relationships are recorded in the catalog compatibility relationships; the hub still requires a suitable USB-C host.",
}

export const creatorBundle: Proposal = {
  id: "creator",
  name: "The creator starter kit",
  items: [{ productId: "c1", qty: 1 }, { productId: "c2", qty: 1 }, { productId: "c3", qty: 1 }],
  discountPct: 10,
  explanation: "USB audio, adjustable lighting, and a desk tripod. Compatibility relationships are recorded; check the microphone adapter before physical mounting.",
}

export const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100)

export function compatibility(a: PublicProduct, b: PublicProduct) {
  return a.compatibleWith.includes(b.id) || b.compatibleWith.includes(a.id)
}

export function checkProposal(p: Proposal, rules: Rules, catalog = products): RuleCheck[] {
  const items = p.items.map(i => ({ product: catalog.find(p => p.id === i.productId), qty: i.qty }))
  const revenue = Math.round(items.reduce((s, i) => s + (i.product?.priceCents ?? 0) * i.qty, 0) * (1 - p.discountPct / 100))
  const cost = items.reduce((s, i) => s + (i.product?.costCents ?? 0) * i.qty, 0)
  const margin = revenue ? ((revenue - cost) / revenue) * 100 : 0
  const primary = items[0]?.product
  return [
    { rule: "Margin", passed: revenue > 0 && margin >= rules.minMarginPct, detail: `${margin.toFixed(1)}% margin · ${rules.minMarginPct}% minimum` },
    { rule: "Discount", passed: p.discountPct >= 0 && p.discountPct <= rules.maxDiscountPct, detail: `${p.discountPct}% discount · ${rules.maxDiscountPct}% maximum` },
    { rule: "Stock", passed: items.length >= 2 && items.every(i => i.product && i.qty > 0 && Number.isInteger(i.qty) && i.product.stock >= i.qty), detail: "At least two products; sufficient stock for each quantity" },
    { rule: "Compatibility", passed: !!primary && items.slice(1).every(i => i.product && compatibility(primary, i.product)), detail: "Every addition must have a recorded relationship with the primary item" },
  ]
}

export const orders = [
  { id: "D-01", productId: "a1", qty: 2 },
  { id: "D-02", productId: "w1", qty: 1 },
  { id: "D-03", productId: "m1", qty: 3 },
  { id: "D-04", productId: "a2", qty: 1 },
]
