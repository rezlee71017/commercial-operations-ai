export type LocalStorageLike = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export type CustomerPreviewOrder = {
  id: string
  createdAt: string
  totalCents: number
  discountPct: number
  status: "preview_confirmed"
  items: Array<{ productId: string; name: string; qty: number; unitPriceCents: number }>
  isPreview: true
  customerName?: string
  deliveryAddress?: string
  deliveryMethod?: string
  giftOption?: boolean
  giftNote?: string
}

export type LocalQuoteRequest = {
  id: string
  customerName: string
  contact: string
  productIds: string[]
  quantities: Record<string, number>
  notes: string
  status: "submitted" | "reviewing" | "quoted" | "accepted" | "declined" | "closed"
  /** Discount the buyer asks for, the seller's offer, and the seller's message. */
  targetPct?: number
  offerPct?: number
  sellerNote?: string
  createdAt: string
  isSynthetic: false
}

export type LocalReturnRequest = {
  id: string
  orderId: string
  productIds: string[]
  reason: string
  status: "requested" | "reviewing" | "approved" | "rejected"
  createdAt: string
  isSynthetic: false
}

function defaultStorage(): LocalStorageLike | null {
  if (typeof window === "undefined") return null
  try { return window.localStorage } catch { return null }
}

export function readLocalList<T>(key: string, storage: LocalStorageLike | null = defaultStorage()): T[] {
  if (!storage) return []
  try {
    const parsed = JSON.parse(storage.getItem(`rezalee.data.v1.${key}`) ?? "null") as { version?: number; items?: unknown } | null
    return parsed?.version === 1 && Array.isArray(parsed.items) ? parsed.items as T[] : []
  } catch { return [] }
}

export function writeLocalList<T>(key: string, items: T[], storage: LocalStorageLike | null = defaultStorage()): boolean {
  if (!storage) return false
  try {
    storage.setItem(`rezalee.data.v1.${key}`, JSON.stringify({ version: 1, items }))
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("rezalee:data-change", { detail: key }))
    return true
  } catch { return false }
}

export function createCustomerPreviewOrder(input: Omit<CustomerPreviewOrder, "isPreview" | "status">): CustomerPreviewOrder {
  if (!input.id || !Number.isInteger(input.totalCents) || input.totalCents < 0 || !Number.isFinite(input.discountPct) || input.discountPct < 0 || input.discountPct > 100) {
    throw new Error("Invalid preview order")
  }
  if (!input.items.length || input.items.some(item => !item.productId || !Number.isInteger(item.qty) || item.qty < 1 || !Number.isInteger(item.unitPriceCents) || item.unitPriceCents < 0)) {
    throw new Error("Invalid preview order items")
  }
  return { ...input, status: "preview_confirmed", isPreview: true }
}

export type LocalListRepository<T> = {
  list(): T[]
  save(items: T[]): boolean
}

export function createLocalListRepository<T>(key: string): LocalListRepository<T> {
  return {
    list: () => readLocalList<T>(key),
    save: items => writeLocalList<T>(key, items),
  }
}

export const customerOrdersRepository = createLocalListRepository<CustomerPreviewOrder>("customer-orders")
export const quoteRequestsRepository = createLocalListRepository<LocalQuoteRequest>("quote-requests")
export const returnRequestsRepository = createLocalListRepository<LocalReturnRequest>("returns")
