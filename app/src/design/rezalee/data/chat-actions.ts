import type { MerchantProduct } from "../types"
import { comparableSpecKeys } from "./compare"
import { findComplementaryProducts } from "./recommendations"

/** Commands the assistant carries out itself. Deterministic: no model is involved. */
export type ChatAction =
  | { type: "add"; productId: string }
  | { type: "remove"; productId: string }
  | { type: "compare"; productIds: string[] }
  | { type: "review_cart" }
  | { type: "choose"; query: string; productIds: string[] }
  | { type: "not_found"; query: string }

export type ActionContext = { products: MerchantProduct[]; shownIds: string[]; selectedIds: string[]; cartIds: string[] }

const FILLER = new Set(["the", "a", "an", "of", "me", "some", "product", "products", "item", "items", "from", "your", "my", "please", "two", "2"])
const ORDINALS: Record<string, number> = { first: 0, second: 1, third: 2, "1st": 0, "2nd": 1, "3rd": 2, last: -1 }

const words = (value: string) => value.toLowerCase().replace(/[^a-z0-9.]+/g, " ").split(" ").filter(Boolean)
const stem = (word: string) => (word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word)
const haystack = (p: MerchantProduct) => new Set(words(`${p.name} ${p.brand} ${p.kind} ${p.category}`).map(stem))
const available = (p: MerchantProduct) => p.isSynthetic === true || p.stock > 0

export function findProducts(query: string, products: MerchantProduct[]): MerchantProduct[] {
  const text = query.toLowerCase().trim()
  const exact = products.filter(p => text === p.name.toLowerCase() || text === p.id.toLowerCase())
  if (exact.length) return exact
  const terms = words(text).filter(word => !FILLER.has(word)).map(stem)
  if (!terms.length) return []
  return products.filter(p => { const hay = haystack(p); return terms.every(term => hay.has(term)) })
}

/** "it", "the second one": refers to products the assistant has just shown. */
function fromShown(query: string, shownIds: string[]): string | null {
  const match = query.toLowerCase().trim().match(/^(?:the\s+)?(it|this|that|first|second|third|1st|2nd|3rd|last)(?:\s+(?:one|product|item))?$/)
  if (!match) return null
  const word = match[1]
  if (word in ORDINALS) return shownIds.at(ORDINALS[word]) ?? null
  return shownIds.length === 1 ? shownIds[0] : null
}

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
  const budget = target.match(/\s+under\s+\$?(\d+(?:\.\d+)?)/i)
  const kind = target.replace(/\s+under\s+\$?\d+(?:\.\d+)?/i, "")
  const matches = findProducts(kind, products)
    .filter(p => available(p) && (!budget || p.priceCents <= Number(budget[1]) * 100))
    .sort((a, b) => b.priceCents - a.priceCents)
  const sameKind = matches.filter(p => p.kind === matches[0]?.kind)
  return sameKind.length >= 2 ? { type: "compare", productIds: sameKind.slice(0, 2).map(p => p.id) } : null
}

export function parseChatAction(input: string, context: ActionContext): ChatAction | null {
  const text = input.trim().replace(/[.!?]+$/, "").replace(/^(?:please\s+|can you\s+|could you\s+)+/i, "").replace(/\s+please$/i, "")

  if (/^(?:review|check|look (?:over|at)|ask about)\s+(?:my\s+|the\s+|this\s+)?(?:cart|bag|basket)\b/i.test(text)) return { type: "review_cart" }

  const change = text.match(/^(add|put|remove|delete|take)\s+(.+?)\s+(?:to|in|into|from|out of)\s+(?:my\s+|the\s+)?(?:cart|bag|basket)$/i)
  if (change) {
    const removing = /^(remove|delete|take)$/i.test(change[1])
    const query = change[2]
    const pool = removing ? context.products.filter(p => context.cartIds.includes(p.id)) : context.products
    const shown = fromShown(query, removing ? context.cartIds : context.shownIds)
    const matches = shown ? pool.filter(p => p.id === shown) : findProducts(query, pool)
    if (!matches.length) return { type: "not_found", query }
    if (matches.length > 1) return { type: "choose", query, productIds: matches.slice(0, 3).map(p => p.id) }
    return { type: removing ? "remove" : "add", productId: matches[0].id }
  }

  const compare = text.match(/^compare\s+(.+)$/i)
  return compare ? compareTarget(compare[1], context) : null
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
      .filter(p => p.kind === product.kind && !inCart.has(p.id) && available(p) && p.priceCents < line.unitPriceCents)
      .sort((a, b) => b.priceCents - a.priceCents)[0]
    return [{ product, qty: line.qty, unitPriceCents: line.unitPriceCents, cheaper }]
  })
  const extras = [...new Map(items.flatMap(item => findComplementaryProducts(item.product, products)).filter(p => !inCart.has(p.id)).map(p => [p.id, p])).values()].slice(0, 3)
  return { items, extras, totalCents: items.reduce((sum, item) => sum + item.unitPriceCents * item.qty, 0) }
}
