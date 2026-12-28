import type { Proposal } from "../types"

/**
 * Small, versioned browser persistence helpers for Rezalee UI preferences.
 * Safe during SSR: every browser API is guarded and failures are non-fatal.
 * Do not persist credentials, tokens, private customer data, or operator secrets.
 */

const STORAGE_PREFIX = "rezlee.ui.v1.";

export type PersistedKey =
  | "theme"
  | "cart"
  | "compare"
  | "mission"
  | "shopper"
  | "savedSetups"
  | "savedPrices"
  | "storefront"
  | "workspace"
  | "assistant"
  | "aiMode"
  | "sellerLowStockThreshold"
  | "wishlist"
  | "recentlyViewed"
  | "assistantEnabled"
  | "notificationsEnabled"
  | "reducedMotion"
  | "density"
  | "productAlerts"
  | "mySetup"
  | "sellerBundleDrafts"
  | "recentSearches"
  | "assistantMemoryEnabled"
  | "sellerReviews"
  | "sellerPromotions"
  | "customerAddresses"
  | "customerProfileName"
  | "customerProfileContact"
  | "customerBudget"
  | "customerPreferredBrands"
  | "customerPreferredCategories"
  | "sellerStoreName"
  | "sellerStoreLogoUrl"
  | "sellerStoreContact"
  | "sellerReorderThreshold"
  | "sellerDeliveryOptions"
  | "sellerNotifications"
  | "sellerAITone"
  | "sellerApprovalPreferences"
  | "sellerDashboardWidgets"
  | "sellerSavedViews"
  | "sellerPinnedCommands";

type Envelope<T> = {
  version: 1;
  savedAt: string;
  value: T;
};

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readPersistedState<T>(
  key: PersistedKey,
  fallback: T,
  validate?: (value: unknown) => value is T,
): T {
  const target = storage();
  if (!target) return fallback;

  try {
    const raw = target.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return fallback;
    const envelope = parsed as Partial<Envelope<unknown>>;
    if (envelope.version !== 1 || !("value" in envelope)) return fallback;
    if (validate && !validate(envelope.value)) return fallback;
    return envelope.value as T;
  } catch {
    return fallback;
  }
}

export function writePersistedState<T>(key: PersistedKey, value: T): boolean {
  const target = storage();
  if (!target) return false;

  try {
    const envelope: Envelope<T> = {
      version: 1,
      savedAt: new Date().toISOString(),
      value,
    };
    target.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(envelope));
    return true;
  } catch {
    // Quota, privacy mode, or browser storage policy: keep the UI usable in memory.
    return false;
  }
}

export function clearPersistedState(key: PersistedKey): void {
  const target = storage();
  if (!target) return;
  try {
    target.removeItem(`${STORAGE_PREFIX}${key}`);
  } catch {
    // Clearing local preferences is best-effort only.
  }
}

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

export function isTheme(value: unknown): value is "light" | "dark" | "system" {
  return value === "light" || value === "dark" || value === "system";
}


export type StorefrontState = {
  view: "Discover" | "Explore" | "Build a bundle";
  category: string;
  query: string;
  brand: string;
  maxPrice: number;
  stockOnly: boolean;
  sortBy?: "featured" | "price-asc" | "price-desc" | "name";
}
export type StorefrontFilters = Omit<StorefrontState, "view">;

export type AssistantMessage = {
  proposed?: { type: "add_to_cart" | "compare"; productIds: string[] }[]
  id: string;
  role: "assistant" | "user";
  text?: string;
  productIds?: string[];
  reasons?: Record<string, string>;
  noMatch?: boolean;
  comparisonIds?: string[];
  cartReview?: boolean;
  answers?: string[];
  projectTitle?: string;
  budgetCents?: number;
  errorBlock?: boolean;
  offlineFallback?: boolean;
  toolTrace?: Array<{ tool: string; resultSummary: string; ok: boolean }>;
  suggestions?: string[];
  bundleProposal?: Proposal;
  missionCard?: boolean;
};

export type AssistantConversation = {
  id: string;
  title: string;
  updatedAt: number;
  messages: AssistantMessage[];
};

export type AssistantMemory = {
  budgetCents?: number
  preferredCategories: string[]
  preferredBrands: string[]
}

export type AssistantState = {
  activeId: string;
  conversations: AssistantConversation[];
  projectIds: string[];
  projectIdsByConversationId?: Record<string, string[]>;
  memoryByConversationId?: Record<string, AssistantMemory>;
  viewedIds?: string[];
  viewedIdsByConversationId?: Record<string, string[]>;
  rejectedProductIdsByConversationId?: Record<string, string[]>;
};

export function isStorefrontFilters(value: unknown): value is StorefrontFilters {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<StorefrontFilters>;
  return typeof state.category === "string" && state.category.length <= 100 &&
    typeof state.query === "string" && state.query.length <= 300 &&
    typeof state.brand === "string" && state.brand.length <= 100 &&
    typeof state.maxPrice === "number" && Number.isFinite(state.maxPrice) && state.maxPrice >= 1 && state.maxPrice <= 2500 &&
    typeof state.stockOnly === "boolean" && (state.sortBy === undefined || state.sortBy === "featured" || state.sortBy === "price-asc" || state.sortBy === "price-desc" || state.sortBy === "name");
}

export function isStorefrontState(value: unknown): value is StorefrontState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<StorefrontState>;
  return (state.view === "Discover" || state.view === "Explore" || state.view === "Build a bundle") && isStorefrontFilters(state);
}

function isAssistantMessage(value: unknown): value is AssistantMessage {
  if (!value || typeof value !== "object") return false;
  const message = value as Partial<AssistantMessage>;
  return typeof message.id === "string" &&
    (message.role === "assistant" || message.role === "user") &&
    (message.text === undefined || typeof message.text === "string") &&
    (message.productIds === undefined || isStringArray(message.productIds)) &&
    (message.comparisonIds === undefined || isStringArray(message.comparisonIds)) &&
    (message.answers === undefined || isStringArray(message.answers)) &&
    (message.reasons === undefined || (typeof message.reasons === "object" && message.reasons !== null && !Array.isArray(message.reasons) && Object.values(message.reasons).every(item => typeof item === "string"))) &&
    (message.noMatch === undefined || typeof message.noMatch === "boolean") &&
    (message.projectTitle === undefined || typeof message.projectTitle === "string") &&
    (message.budgetCents === undefined || (typeof message.budgetCents === "number" && Number.isFinite(message.budgetCents))) &&
    (message.errorBlock === undefined || typeof message.errorBlock === "boolean") &&
    (message.offlineFallback === undefined || typeof message.offlineFallback === "boolean") &&
    (message.toolTrace === undefined || (Array.isArray(message.toolTrace) && message.toolTrace.every(trace => typeof trace === "object" && trace !== null && typeof trace.tool === "string" && typeof trace.resultSummary === "string" && typeof trace.ok === "boolean"))) &&
    (message.suggestions === undefined || isStringArray(message.suggestions)) &&
    (message.bundleProposal === undefined || (typeof message.bundleProposal === "object" && message.bundleProposal !== null && Array.isArray(message.bundleProposal.items) && message.bundleProposal.items.every(item => typeof item.productId === "string" && Number.isInteger(item.qty) && item.qty > 0) && typeof message.bundleProposal.discountPct === "number" && typeof message.bundleProposal.explanation === "string"));
}

export function isAssistantState(value: unknown): value is AssistantState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<AssistantState>;
  const memoryValid = state.memoryByConversationId === undefined || (typeof state.memoryByConversationId === "object" && state.memoryByConversationId !== null && !Array.isArray(state.memoryByConversationId) && Object.values(state.memoryByConversationId).every(memory => typeof memory === "object" && memory !== null && (memory.budgetCents === undefined || (Number.isSafeInteger(memory.budgetCents) && memory.budgetCents > 0)) && isStringArray(memory.preferredCategories) && isStringArray(memory.preferredBrands)))
  const projectsValid = state.projectIdsByConversationId === undefined || (typeof state.projectIdsByConversationId === "object" && state.projectIdsByConversationId !== null && !Array.isArray(state.projectIdsByConversationId) && Object.values(state.projectIdsByConversationId).every(isStringArray))
  const viewedValid = state.viewedIdsByConversationId === undefined || (typeof state.viewedIdsByConversationId === "object" && state.viewedIdsByConversationId !== null && !Array.isArray(state.viewedIdsByConversationId) && Object.values(state.viewedIdsByConversationId).every(isStringArray))
  const rejectedValid = state.rejectedProductIdsByConversationId === undefined || (typeof state.rejectedProductIdsByConversationId === "object" && state.rejectedProductIdsByConversationId !== null && !Array.isArray(state.rejectedProductIdsByConversationId) && Object.values(state.rejectedProductIdsByConversationId).every(isStringArray))
  return typeof state.activeId === "string" && isStringArray(state.projectIds) && projectsValid && viewedValid && rejectedValid && (state.viewedIds === undefined || isStringArray(state.viewedIds)) && memoryValid &&
    Array.isArray(state.conversations) && state.conversations.every((item) => {
      if (!item || typeof item !== "object") return false;
      const conversation = item as Partial<AssistantConversation>;
      return typeof conversation.id === "string" && typeof conversation.title === "string" &&
        Number.isFinite(conversation.updatedAt) && Array.isArray(conversation.messages) &&
        conversation.messages.every(isAssistantMessage);
    }) && state.conversations.length > 0 && state.conversations.length <= 30 &&
    state.conversations.some((item) => item.id === state.activeId);
}
