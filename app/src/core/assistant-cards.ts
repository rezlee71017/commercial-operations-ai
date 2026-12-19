import type { PublicProduct } from "./public"
import { buildCustomerQuote, type CustomerQuote } from "./customer-quote"
import type { Rules } from "./types"

const NON_ENGLISH = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/
export const ENGLISH_ONLY_FALLBACK = "I can only reply in English. Please rephrase your request and I will help you find or compare items from our catalog."

export type AssistantCard = { id: string; name: string; priceCents: number; stock: number; inStock: boolean }

export function guardEnglishAnswer(answer: string): string {
  return NON_ENGLISH.test(answer) ? ENGLISH_ONLY_FALLBACK : answer
}

export function cardsFromCatalog(ids: string[], products: Array<Pick<PublicProduct, "id" | "name" | "priceCents" | "stock">>): AssistantCard[] {
  const byId = new Map(products.map(product => [product.id, product]))
  return ids.flatMap(id => {
    const product = byId.get(id)
    if (!product || !Number.isInteger(product.priceCents) || !Number.isInteger(product.stock)) return []
    return [{ id: product.id, name: product.name, priceCents: product.priceCents, stock: product.stock, inStock: product.stock > 0 }]
  })
}

/** Bundle quotes only. The customer never invents a discount; seller rules decide. */
export function quoteBundle(cards: AssistantCard[], rules: Rules, budgetCents?: number): CustomerQuote | null {
  if (cards.length < 2) return null
  return buildCustomerQuote({
    items: cards.map(card => ({ productId: card.id, qty: 1 })),
    purpose: "bundle",
    ...(budgetCents ? { budgetCents } : {}),
  }, cards.map(card => ({
    id: card.id,
    name: card.name,
    category: "Catalog",
    priceCents: card.priceCents,
    costCents: card.priceCents,
    stock: card.stock,
    compatibleWith: [],
    isSynthetic: false,
  })), rules)
}
