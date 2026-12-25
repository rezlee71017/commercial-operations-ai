import type { MerchantProduct } from "../types"
import type { Mission } from "./mission"
import { isAvailable, normalize } from "./taxonomy"
import { findProducts, fromShown, parseBudgetCents, understand, type Intent } from "./understand"
import { comparableSpecKeys } from "./compare"
import { findComplementaryProducts } from "./recommendations"

/** Commands the assistant carries out itself. Deterministic: no model is involved. */
export type ChatAction =
  | Intent
  | { type: "compare"; productIds: string[] }
  | { type: "not_found"; query: string }

export type ActionContext = { products: MerchantProduct[]; shownIds: string[]; selectedIds: string[]; cartIds: string[]; mission?: Mission | null }

function compareTarget(target: string, context: ActionContext): ChatAction | null {
  const { products, shownIds, selectedIds } = context
  if (/^(these|them|those|selected|these products|the selected products)$/i.test(target)) {
    const ids = (selectedIds.length >= 2 ? selectedIds : shownIds).slice(0, 4)
    return ids.length >= 2 ? { type: "compare", productIds: ids } : null
  }
  const sides = target.split(/\s+(?:and|vs\.?|versus|with|to)\s+|\s*,\s*/i).filter(Boolean)
  if (sides.length >= 2) {
    const ids: string[] = []
    for (const side of sides.slice(0, 4)) {
      const id = fromShown(side, shownIds) ?? findProducts(side, products).find(p => !ids.includes(p.id))?.id
      if (!id) return { type: "not_found", query: side }
      ids.push(id)
    }
    return { type: "compare", productIds: ids }
  }
  // "compare 2 phones under $700": pick two of that kind, highest listed price first.
  const budget = parseBudgetCents(target)
  const kind = target.replace(/\s*\b(?:under|below|less than|up to)\s+\$?\d+(?:\.\d+)?/i, "")
  const matches = findProducts(kind, products)
    .filter(p => isAvailable(p) && (budget === undefined || p.priceCents <= budget))
    .sort((a, b) => b.priceCents - a.priceCents)
  const sameKind = matches.filter(p => p.kind === matches[0]?.kind)
  return sameKind.length >= 2 ? { type: "compare", productIds: sameKind.slice(0, 2).map(p => p.id) } : null
}

export function parseChatAction(input: string, context: ActionContext): ChatAction | null {
  const text = normalize(input).replace(/[.!?]+$/, "").replace(/^(?:please\s+|can you\s+|could you\s+)+/, "").replace(/\s+please$/, "")
  const compare = text.match(/^compare\s+(.+)$/)
  if (compare) return compareTarget(compare[1], context)
  return understand(input, context)
}

export type CompareRow = { label: string; values: string[]; differs: boolean }

export function compareRows(items: MerchantProduct[]): CompareRow[] {
  const rows = [
    { label: "brand", values: items.map(p => p.brand) },
    { label: "availability", values: items.map(p => (p.isSynthetic ? "Not verified" : p.stock > 0 ? "In stock" : "Out of stock")) },
    ...comparableSpecKeys(items, false).map(key => ({ label: key, values: items.map(p => p.specs[key] || "Not recorded") })),
    { label: "trade-off", values: items.map(p => p.limitation || "Not recorded") },
  ]
  return rows.map(row => ({ ...row, differs: new Set(row.values).size > 1 }))
}

export function reviewCart(lines: Array<{ productId: string; qty: number; unitPriceCents: number }>, products: MerchantProduct[]) {
  const byId = new Map(products.map(p => [p.id, p]))
  const inCart = new Set(lines.map(line => line.productId))
  const items = lines.flatMap(line => {
    const product = byId.get(line.productId)
    if (!product) return []
    const cheaper = products
      .filter(p => p.kind === product.kind && !inCart.has(p.id) && isAvailable(p) && p.priceCents < line.unitPriceCents)
      .sort((a, b) => b.priceCents - a.priceCents)[0]
    return [{ product, qty: line.qty, unitPriceCents: line.unitPriceCents, cheaper }]
  })
  const extras = [...new Map(items.flatMap(item => findComplementaryProducts(item.product, products)).filter(p => !inCart.has(p.id)).map(p => [p.id, p])).values()].slice(0, 3)
  return { items, extras, totalCents: items.reduce((sum, item) => sum + item.unitPriceCents * item.qty, 0) }
}
