import type { MerchantProduct, Proposal, Rules } from "../types"

export type Repository<T extends { id: string }> = {
  list(): Promise<T[]>
  get(id: string): Promise<T | null>
  upsert(value: T): Promise<void>
  remove(id: string): Promise<void>
  clear(): Promise<void>
}

export type ReviewRecord = { id: string; productId: string; customerId: string; rating: 1 | 2 | 3 | 4 | 5; title: string; body: string; status: "new" | "replied" | "flagged" | "archived"; replyDraft?: string; createdAt: string; isSynthetic: boolean }
export type CustomerRecord = { id: string; displayName: string; email?: string; segment: "New" | "Loyal" | "VIP" | "At risk"; lifetimeValueCents: number; orderIds: string[]; isSynthetic: boolean }
export type AddressRecord = { id: string; label: string; recipient: string; address: string; city: string; postalCode: string; isDefault: boolean; isSynthetic: boolean }
export type AlertRecord = { id: string; productId: string; type: "price_drop" | "back_in_stock"; thresholdCents?: number; enabled: boolean; createdAt: string }
export type QuoteRequestRecord = { id: string; customerName: string; contact: string; productIds: string[]; quantities: Record<string, number>; notes: string; status: "draft" | "submitted" | "reviewing" | "quoted" | "closed"; createdAt: string; isSynthetic: boolean }
export type ReturnRequestRecord = { id: string; orderId: string; productIds: string[]; reason: string; status: "requested" | "reviewing" | "approved" | "rejected"; createdAt: string; isSynthetic: boolean }
export type PromotionRecord = { id: string; name: string; productIds: string[]; discountPct: number; startsAt: string; endsAt: string; status: "draft" | "scheduled" | "active" | "paused"; isSynthetic: boolean }
export type CommerceEvent = { id: string; type: "view" | "search" | "no_result" | "add_to_cart" | "compare" | "bundle" | "checkout" | "ai_query"; productId?: string; query?: string; sessionId?: string; at: string; isSynthetic: boolean }
export type CustomerSettings = { id: "customer"; theme: "light" | "dark" | "system"; language: string; preferredBudgetCents?: number; preferredBrands: string[]; preferredCategories: string[]; assistantEnabled: boolean; notificationsEnabled: boolean; reducedMotion: boolean; density: "comfortable" | "compact" }
export type SellerSettings = { id: "seller"; storeName: string; currency: string; lowStockThreshold: number; reorderThreshold: number; deliveryOptions: string[]; dashboardWidgets: string[]; aiTone: "concise" | "balanced" | "detailed"; requireApprovalFor: string[] }
export type AIActionRecord = { id: string; type: string; summary: string; status: "suggested" | "submitted" | "approved" | "rejected" | "executed"; evidence: string[]; createdAt: string; isSynthetic: boolean }
export type WishlistRecord = { id: string; productId: string; addedAt: string }
export type LocalSettingsRecord = CustomerSettings | SellerSettings

/**
 * API contracts for swapping local repositories with server-backed implementations.
 * Reviews: GET /api/customer/reviews?productId=... -> {items: ReviewRecord[]}; POST /api/customer/reviews -> ReviewRecord; PATCH /api/customer/reviews/:id -> ReviewRecord. Errors: 400 invalid rating/body, 401 unauthenticated, 404 product/review missing.
 * Customers: GET /api/operator/customers?segment=... -> {items: CustomerRecord[]}; GET /api/operator/customers/:id -> {customer, orders, reviews}. Errors: 401/403 access denied, 404 customer missing.
 * Wishlist: GET /api/customer/wishlist -> {items: WishlistRecord[]}; PUT /api/customer/wishlist/:productId -> WishlistRecord; DELETE /api/customer/wishlist/:productId -> {ok:true}. Errors: 401 unauthenticated, 404 product missing.
 * Addresses: GET /api/customer/addresses -> {items: AddressRecord[]}; POST /api/customer/addresses -> AddressRecord; PATCH/DELETE /api/customer/addresses/:id. Errors: 400 invalid address, 401 unauthenticated, 404 address missing.
 * Alerts: GET /api/customer/alerts -> {items: AlertRecord[]}; POST /api/customer/alerts -> AlertRecord; PATCH/DELETE /api/customer/alerts/:id. Errors: 400 invalid threshold, 401 unauthenticated, 404 alert/product missing.
 * Quote requests: POST /api/customer/quote-requests -> QuoteRequestRecord; GET /api/operator/quote-requests?status=... -> {items: QuoteRequestRecord[]}; PATCH /api/operator/quote-requests/:id -> QuoteRequestRecord. Errors: 400 invalid quantities, 401/403 access denied, 404 request missing.
 * Returns: POST /api/customer/returns -> ReturnRequestRecord; GET /api/operator/returns -> {items: ReturnRequestRecord[]}; PATCH /api/operator/returns/:id -> ReturnRequestRecord. Errors: 400 invalid reason/items, 401/403 access denied, 404 order/return missing.
 * Promotions: GET /api/operator/promotions -> {items: PromotionRecord[]}; POST /api/operator/promotions -> PromotionRecord; PATCH/DELETE /api/operator/promotions/:id. Errors: 400 invalid schedule/discount, 401/403 access denied, 409 margin policy rejected.
 * Events: POST /api/events/batch -> {accepted:number}; GET /api/operator/events?from=...&to=... -> {items: CommerceEvent[]}. Errors: 400 invalid event payload, 401/403 access denied.
 * Settings: GET/PUT /api/customer/settings -> CustomerSettings; GET/PUT /api/operator/settings -> SellerSettings. Errors: 400 invalid preferences, 401/403 access denied.
 * AI actions: POST /api/assistant/actions -> AIActionRecord; GET /api/operator/ai-actions -> {items: AIActionRecord[]}; PATCH /api/operator/ai-actions/:id/decision -> AIActionRecord. Errors: 400 invalid action, 401/403 access denied, 409 policy rejected.
 * Catalog remains sourced from getProducts()/MerchantProduct; cart and compare remain shared app state; rules remain sourced from the existing policy API. All monetary values are integer cents.
 */
export type RezaleeContracts = {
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
  catalog: { list(): Promise<MerchantProduct[]> }
  rules: { get(): Promise<Rules> }
  proposals: Repository<Proposal & { id: string }>
}
