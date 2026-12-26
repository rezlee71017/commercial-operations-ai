import type { MerchantProduct } from "../types"
import { slotById } from "./taxonomy"

/** What Rezalee remembers about the shopper: visible, editable, stored in this browser only. */
export type Watch = { productId: string; kind: "price" | "stock"; priceCents: number; targetCents?: number }
/** Watches the total of a whole plan, including seller offers. */
export type SetupWatch = { totalCents: number }
export type ShopperMemory = { budgetCents?: number; owned: string[]; likes: string[]; avoids: string[]; watches: Watch[]; setup?: SetupWatch }
export const EMPTY_MEMORY: ShopperMemory = { owned: [], likes: [], avoids: [], watches: [] }

export type MemoryPatch = { budgetCents?: number; own?: string[]; disown?: string[]; like?: string[]; avoid?: string[]; forgetBrands?: string[]; watch?: Watch[]; unwatch?: string[] }

const union = (a: string[], b: string[] = []) => [...new Set([...a, ...b])]
export function remember(memory: ShopperMemory, patch: MemoryPatch): ShopperMemory {
  const drop = new Set(patch.forgetBrands ?? [])
  const watched = new Set([...(patch.watch ?? []).map(w => w.productId), ...(patch.unwatch ?? [])])
  return {
    budgetCents: patch.budgetCents ?? memory.budgetCents,
    setup: memory.setup,
    owned: union(memory.owned, patch.own).filter(s => !patch.disown?.includes(s)),
    likes: union(memory.likes, patch.like).filter(b => !drop.has(b) && !patch.avoid?.includes(b)),
    avoids: union(memory.avoids, patch.avoid).filter(b => !drop.has(b) && !patch.like?.includes(b)),
    watches: [...memory.watches.filter(w => !watched.has(w.productId)), ...(patch.watch ?? [])].slice(-30),
  }
}

export const watchFor = (product: MerchantProduct): Watch => ({ productId: product.id, kind: product.stock > 0 ? "price" : "stock", priceCents: product.priceCents })

export type Alert = { productId: string; text: string }
const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`
export function checkWatches(memory: ShopperMemory, products: MerchantProduct[]): Alert[] {
  return memory.watches.flatMap(watch => {
    const product = products.find(p => p.id === watch.productId)
    if (!product) return []
    if (watch.kind === "stock") return product.stock > 0 ? [{ productId: product.id, text: `${product.name} is back in stock at ${money(product.priceCents)}.` }] : []
    return (watch.targetCents ? product.priceCents <= watch.targetCents : product.priceCents < watch.priceCents) ? [{ productId: product.id, text: `${product.name} dropped from ${money(watch.priceCents)} to ${money(product.priceCents)}.` }] : []
  })
}

export function describeMemory(memory: ShopperMemory, products: MerchantProduct[]): string[] {
  const lines: string[] = []
  if (memory.budgetCents) lines.push(`Budget: ${money(memory.budgetCents)}`)
  if (memory.owned.length) lines.push(`You already have: ${memory.owned.map(s => slotById(s)?.label.toLowerCase() ?? s).join(", ")}`)
  if (memory.likes.length) lines.push(`You prefer: ${memory.likes.join(", ")}`)
  if (memory.avoids.length) lines.push(`You avoid: ${memory.avoids.join(", ")}`)
  if (memory.watches.length) lines.push(`You are watching: ${memory.watches.map(w => products.find(p => p.id === w.productId)?.name ?? w.productId).join(", ")}`)
  return lines
}

const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(v => typeof v === "string")
export function isShopperMemory(value: unknown): value is ShopperMemory {
  if (!value || typeof value !== "object") return false
  const m = value as Partial<ShopperMemory>
  return (m.budgetCents === undefined || (Number.isInteger(m.budgetCents) && m.budgetCents > 0)) && strings(m.owned) && strings(m.likes) && strings(m.avoids) &&
    Array.isArray(m.watches) && m.watches.every(w => w && typeof w.productId === "string" && (w.kind === "price" || w.kind === "stock") && Number.isInteger(w.priceCents))
}
