import type { CartLine } from "../types"

export type CartQuoteItem = {
  product: { id: string; stock: number }
  qty: number
  unitPriceCents: number
}

export type CartQuoteInput = {
  items: CartQuoteItem[]
  missingProductIds: string[]
  policy: { status: "validated" | "blocked" | "demo" | "unavailable" }
}

export type CartApplyResult = { ok: true; lines: CartLine[] } | { ok: false; lines: CartLine[]; reason: "missing_product" | "insufficient_stock" | "invalid_quantity" | "policy_blocked" }

/** Apply a validated catalog quote against the latest cart snapshot. */
export function applyCartQuote(current: CartLine[], quote: CartQuoteInput): CartApplyResult {
  if (quote.policy.status === "blocked" || quote.policy.status === "unavailable") return { ok: false, lines: current, reason: "policy_blocked" }
  if (quote.missingProductIds.length) return { ok: false, lines: current, reason: "missing_product" }
  if (quote.items.some(item => !Number.isInteger(item.qty) || item.qty < 1 || !Number.isInteger(item.unitPriceCents) || item.unitPriceCents < 0)) {
    return { ok: false, lines: current, reason: "invalid_quantity" }
  }
  const requestedById = new Map<string, number>()
  for (const item of quote.items) requestedById.set(item.product.id, (requestedById.get(item.product.id) ?? 0) + item.qty)
  for (const [productId, requested] of requestedById) {
    const item = quote.items.find(line => line.product.id === productId)
    const existing = current.filter(line => line.productId === productId).reduce((sum, line) => sum + line.qty, 0)
    if (!item || item.product.stock < existing + requested) return { ok: false, lines: current, reason: "insufficient_stock" }
  }
  const next = [...current]
  for (const item of quote.items) {
    const index = next.findIndex(line => line.productId === item.product.id && line.unitPriceCents === item.unitPriceCents)
    if (index >= 0) next[index] = { ...next[index], qty: next[index].qty + item.qty }
    else next.push({ productId: item.product.id, qty: item.qty, unitPriceCents: item.unitPriceCents })
  }
  return { ok: true, lines: next }
}

/** Tells the shopper the real reason a server quote was refused. */
export function blockedQuoteMessage(quote: { items: Array<{ product: { id: string }; qty: number }>; missingProductIds: string[] }, catalog: Array<{ id: string; name: string; stock: number }>): string {
  const short = quote.items.flatMap(item => {
    const product = catalog.find(p => p.id === item.product.id)
    return product && product.stock < item.qty ? [product.stock <= 0 ? `${product.name} is sold out` : `${product.name} has only ${product.stock} left`] : []
  })
  if (short.length) return `${short.join(", ")}. Your bag was not changed.`
  if (quote.missingProductIds.length) return "An item is no longer sold here. Your bag was not changed."
  return "The store could not confirm the price just now. Please try again. Your bag was not changed."
}

/** Prevent duplicate in-flight submissions for the same cart action. */
export class CartOperationGate {
  private readonly pending = new Set<string>()

  begin(key: string): boolean {
    if (!key || this.pending.has(key)) return false
    this.pending.add(key)
    return true
  }

  finish(key: string): void {
    this.pending.delete(key)
  }
}


/** A changed cart invalidates any success message from a previous order. */
export function cartUpdateState<T>(nextCart: T[]): { cart: T[]; checkoutMessage: "" } {
  return { cart: nextCart, checkoutMessage: "" }
}

export type CheckoutFeedbackReset = { idempotencyKey: null; message: ""; error: "" }

export function clearCheckoutFeedback(): CheckoutFeedbackReset {
  return { idempotencyKey: null, message: "", error: "" }
}
