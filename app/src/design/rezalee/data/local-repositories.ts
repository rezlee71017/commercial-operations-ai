import type {
  AIActionRecord, AddressRecord, AlertRecord, CommerceEvent, CustomerRecord, CustomerSettings,
  PromotionRecord, QuoteRequestRecord, Repository, ReviewRecord, ReturnRequestRecord,
  SellerSettings, WishlistRecord,
} from "./contracts"
import type { Proposal } from "../types"

export type KeyValueStorage = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }
type Envelope<T> = { version: 1; items: T[] }

const memory = new Map<string, string>()
const memoryStorage: KeyValueStorage = {
  getItem: key => memory.get(key) ?? null,
  setItem: (key, value) => { memory.set(key, value) },
  removeItem: key => { memory.delete(key) },
}

function browserStorage(): KeyValueStorage {
  if (typeof window === "undefined") return memoryStorage
  try { return window.localStorage } catch { return memoryStorage }
}

export function createLocalRepository<T extends { id: string }>(key: string, seed: T[] = [], storage: KeyValueStorage = browserStorage()): Repository<T> {
  const storageKey = `rezalee.data.v1.${key}`
  const read = (): T[] => {
    try {
      const raw = storage.getItem(storageKey)
      if (!raw) return [...seed]
      const parsed = JSON.parse(raw) as Partial<Envelope<T>>
      if (parsed.version !== 1 || !Array.isArray(parsed.items)) return [...seed]
      return parsed.items.filter(item => item && typeof item.id === "string")
    } catch { return [...seed] }
  }
  const write = (items: T[]) => storage.setItem(storageKey, JSON.stringify({ version: 1, items } satisfies Envelope<T>))
  return {
    async list() { return read() },
    async get(id) { return read().find(item => item.id === id) ?? null },
    async upsert(value) {
      const items = read()
      const index = items.findIndex(item => item.id === value.id)
      if (index < 0) items.push(value)
      else items[index] = value
      write(items)
    },
    async remove(id) { write(read().filter(item => item.id !== id)) },
    async clear() { storage.removeItem(storageKey) },
  }
}

export type LocalRezaleeRepositories = {
  reviews: Repository<ReviewRecord>
  customers: Repository<CustomerRecord>
  wishlist: Repository<WishlistRecord>
  addresses: Repository<AddressRecord>
  alerts: Repository<AlertRecord>
  quoteRequests: Repository<QuoteRequestRecord>
  returns: Repository<ReturnRequestRecord>
  promotions: Repository<PromotionRecord>
  events: Repository<CommerceEvent>
  customerSettings: Repository<CustomerSettings>
  sellerSettings: Repository<SellerSettings>
  aiActions: Repository<AIActionRecord>
  proposals: Repository<Proposal & { id: string }>
}

export function createLocalRezaleeRepositories(storage: KeyValueStorage = browserStorage()): LocalRezaleeRepositories {
  return {
    reviews: createLocalRepository<ReviewRecord>("reviews", [], storage),
    customers: createLocalRepository<CustomerRecord>("customers", [], storage),
    wishlist: createLocalRepository<WishlistRecord>("wishlist-records", [], storage),
    addresses: createLocalRepository<AddressRecord>("addresses", [], storage),
    alerts: createLocalRepository<AlertRecord>("alerts", [], storage),
    quoteRequests: createLocalRepository<QuoteRequestRecord>("quote-requests", [], storage),
    returns: createLocalRepository<ReturnRequestRecord>("returns", [], storage),
    promotions: createLocalRepository<PromotionRecord>("promotions", [], storage),
    events: createLocalRepository<CommerceEvent>("events", [], storage),
    customerSettings: createLocalRepository<CustomerSettings>("customer-settings", [{ id: "customer", theme: "light", language: "en", preferredBrands: [], preferredCategories: [], assistantEnabled: true, notificationsEnabled: true, reducedMotion: false, density: "comfortable" }], storage),
    sellerSettings: createLocalRepository<SellerSettings>("seller-settings", [{ id: "seller", storeName: "Rezalee Store", currency: "USD", lowStockThreshold: 5, reorderThreshold: 5, deliveryOptions: ["Standard"], dashboardWidgets: ["attention", "sales", "inventory"], aiTone: "balanced", requireApprovalFor: ["pricing", "discounts", "catalog-wide changes"] }], storage),
    aiActions: createLocalRepository<AIActionRecord>("ai-actions", [], storage),
    proposals: createLocalRepository<Proposal & { id: string }>("proposals", [], storage),
  }
}
