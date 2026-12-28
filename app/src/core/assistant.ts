// Server-side bridge to the Python AI service. The browser never sees service credentials or its URL.
import type { AgentRunRequest, AssistantContext as ServiceContext } from "@/api/generated/ai-service"
import { guardEnglishAnswer, type AssistantCard } from "./assistant-cards"

export type AssistantTurn = { role: "user" | "assistant"; content: string }
export type AssistantContext = {
  budgetCents?: number
  preferredCategories?: string[]
  preferredBrands?: string[]
  productId?: string
  cart?: Array<{ productId: string; qty: number }>
  viewedIds?: string[]
  comparedIds?: string[]
  rejectedProductIds?: string[]
  shownProductIds?: string[]
  scenario?: string
}
export type AssistantInput = {
  message: string
  history: AssistantTurn[]
  sessionId?: string
  context?: AssistantContext
  budgetDollars?: number
}

export type AssistantToolTrace = {
  tool: string
  inputs: Record<string, unknown>
  resultSummary: string
  productIds: string[]
  ok: boolean
}
export type AssistantApiError = { error: string; code: AssistantErrorCode }
export type AssistantErrorCode = "bad_request" | "assistant_not_configured" | "assistant_busy" | "assistant_timeout" | "assistant_unavailable" | "assistant_error"
export type AssistantResult =
  | { ok: true; status: "answered" | "step_limit" | "failed"; answer: string; toolTrace: AssistantToolTrace[]; recommendedProductIds: string[]; answerPath?: "llm" | "deterministic"; sessionId?: string; cards?: AssistantCard[]; actions?: ProposedAction[] }
  | { ok: false; code: AssistantErrorCode; message: string; httpStatus: number }

const MAX_MESSAGE = 2000
const MAX_HISTORY = 12
const MAX_IDS = 20
const MAX_PREFS = 10
const MAX_BUDGET_CENTS = 100_000_000
const DEFAULT_TIMEOUT_MS = 45_000

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
function isStringList(value: unknown, maxItems: number, maxLength: number): value is string[] {
  return Array.isArray(value) && value.length <= maxItems && value.every(item => typeof item === "string" && item.trim().length > 0 && item.length <= maxLength)
}
function isProductId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9._:-]{1,64}$/.test(value)
}

export function parseAssistantBody(body: unknown): { ok: true; value: AssistantInput } | { ok: false; message: string } {
  if (!isRecord(body)) return { ok: false, message: "A JSON body is required" }
  const message = typeof body.message === "string" ? body.message.trim() : ""
  if (!message) return { ok: false, message: "message is required" }
  if (message.length > MAX_MESSAGE) return { ok: false, message: `message must be at most ${MAX_MESSAGE} characters` }

  const history: AssistantTurn[] = []
  if (body.history !== undefined) {
    if (!Array.isArray(body.history) || body.history.length > MAX_HISTORY) return { ok: false, message: `history must be a list of at most ${MAX_HISTORY} turns` }
    for (const item of body.history) {
      if (!isRecord(item) || (item.role !== "user" && item.role !== "assistant") || typeof item.content !== "string" || item.content.length > MAX_MESSAGE) {
        return { ok: false, message: "each history turn needs role user or assistant and text content" }
      }
      history.push({ role: item.role, content: item.content })
    }
  }

  let sessionId: string | undefined
  if (body.sessionId !== undefined) {
    if (typeof body.sessionId !== "string" || !/^[A-Za-z0-9._:-]{1,80}$/.test(body.sessionId)) return { ok: false, message: "sessionId is invalid" }
    sessionId = body.sessionId
  }

  let budgetDollars: number | undefined
  if (body.budgetDollars !== undefined) {
    if (typeof body.budgetDollars !== "number" || !Number.isFinite(body.budgetDollars) || body.budgetDollars <= 0 || body.budgetDollars > 1_000_000) {
      return { ok: false, message: "budgetDollars must be a positive number" }
    }
    budgetDollars = body.budgetDollars
  }

  let context: AssistantContext | undefined
  if (body.context !== undefined) {
    if (!isRecord(body.context)) return { ok: false, message: "context must be an object" }
    const raw = body.context
    const allowed = new Set(["budgetCents", "preferredCategories", "preferredBrands", "productId", "cart", "viewedIds", "comparedIds", "rejectedProductIds", "shownProductIds", "scenario"])
    if (Object.keys(raw).some(key => !allowed.has(key))) return { ok: false, message: "context may contain only stated preferences and product identifiers" }
    if (raw.budgetCents !== undefined && (typeof raw.budgetCents !== "number" || !Number.isSafeInteger(raw.budgetCents) || raw.budgetCents < 1 || raw.budgetCents > MAX_BUDGET_CENTS)) {
      return { ok: false, message: "context.budgetCents must be a positive integer in cents" }
    }
    if (raw.preferredCategories !== undefined && !isStringList(raw.preferredCategories, MAX_PREFS, 80)) return { ok: false, message: "context.preferredCategories is invalid" }
    if (raw.preferredBrands !== undefined && !isStringList(raw.preferredBrands, MAX_PREFS, 80)) return { ok: false, message: "context.preferredBrands is invalid" }
    if (raw.productId !== undefined && !isProductId(raw.productId)) return { ok: false, message: "context.productId is invalid" }
    if (raw.viewedIds !== undefined && (!Array.isArray(raw.viewedIds) || raw.viewedIds.length > MAX_IDS || !raw.viewedIds.every(isProductId))) return { ok: false, message: "context.viewedIds is invalid" }
    if (raw.comparedIds !== undefined && (!Array.isArray(raw.comparedIds) || raw.comparedIds.length > 10 || !raw.comparedIds.every(isProductId))) return { ok: false, message: "context.comparedIds is invalid" }
    if (raw.rejectedProductIds !== undefined && (!Array.isArray(raw.rejectedProductIds) || raw.rejectedProductIds.length > MAX_IDS || !raw.rejectedProductIds.every(isProductId))) return { ok: false, message: "context.rejectedProductIds is invalid" }
    if (raw.shownProductIds !== undefined && (!Array.isArray(raw.shownProductIds) || raw.shownProductIds.length > MAX_IDS || !raw.shownProductIds.every(isProductId))) return { ok: false, message: "context.shownProductIds is invalid" }
    if (raw.scenario !== undefined && (typeof raw.scenario !== "string" || raw.scenario.length > 80 || !/^[a-z0-9_-]+$/i.test(raw.scenario))) return { ok: false, message: "context.scenario is invalid" }
    const identifierCount = (Array.isArray(raw.cart) ? raw.cart.length : 0) + (Array.isArray(raw.viewedIds) ? raw.viewedIds.length : 0) + (Array.isArray(raw.comparedIds) ? raw.comparedIds.length : 0) + Number(raw.productId !== undefined)
    if (identifierCount > 50) return { ok: false, message: "context may contain at most 50 product identifiers" }
    let cart: Array<{ productId: string; qty: number }> | undefined
    if (raw.cart !== undefined) {
      if (!Array.isArray(raw.cart) || raw.cart.length > MAX_IDS || !raw.cart.every(line => isRecord(line) && Object.keys(line).every(key => key === "productId" || key === "qty") && isProductId(line.productId) && Number.isInteger(line.qty) && Number(line.qty) >= 1 && Number(line.qty) <= 99)) {
        return { ok: false, message: "context.cart is invalid" }
      }
      cart = raw.cart.map(line => ({ productId: String((line as Record<string, unknown>).productId), qty: Number((line as Record<string, unknown>).qty) }))
    }
    context = {
      ...(typeof raw.budgetCents === "number" ? { budgetCents: raw.budgetCents } : {}),
      ...(Array.isArray(raw.preferredCategories) ? { preferredCategories: raw.preferredCategories as string[] } : {}),
      ...(Array.isArray(raw.preferredBrands) ? { preferredBrands: raw.preferredBrands as string[] } : {}),
      ...(typeof raw.productId === "string" ? { productId: raw.productId } : {}),
      ...(cart ? { cart } : {}),
      ...(Array.isArray(raw.viewedIds) ? { viewedIds: raw.viewedIds as string[] } : {}),
      ...(Array.isArray(raw.comparedIds) ? { comparedIds: raw.comparedIds as string[] } : {}),
      ...(Array.isArray(raw.rejectedProductIds) ? { rejectedProductIds: raw.rejectedProductIds as string[] } : {}),
      ...(Array.isArray(raw.shownProductIds) ? { shownProductIds: raw.shownProductIds as string[] } : {}),
      ...(typeof raw.scenario === "string" ? { scenario: raw.scenario } : {}),
    }
  }
  return { ok: true, value: { message, history, ...(sessionId ? { sessionId } : {}), ...(context ? { context } : {}), ...(budgetDollars ? { budgetDollars } : {}) } }
}

const fail = (code: AssistantErrorCode, httpStatus: number, message: string): AssistantResult => ({ ok: false, code, message, httpStatus })

function toServiceContext(context: AssistantContext | undefined): ServiceContext | undefined {
  if (!context) return undefined
  return {
    ...(context.budgetCents !== undefined ? { budget_cents: context.budgetCents } : {}),
    ...(context.preferredCategories ? { preferred_categories: context.preferredCategories } : {}),
    ...(context.preferredBrands ? { preferred_brands: context.preferredBrands } : {}),
    ...(context.productId ? { product_id: context.productId } : {}),
    ...(context.cart ? { cart: context.cart.map(line => ({ product_id: line.productId, qty: line.qty })) } : {}),
    ...(context.viewedIds ? { viewed_ids: context.viewedIds } : {}),
    ...(context.comparedIds ? { compared_ids: context.comparedIds } : {}),
    ...(context.rejectedProductIds ? { rejected_product_ids: context.rejectedProductIds } : {}),
    ...(context.shownProductIds ? { shown_product_ids: context.shownProductIds } : {}),
    ...(context.scenario ? { scenario: context.scenario } : {}),
  }
}

export type ProposedAction = { type: "add_to_cart" | "compare"; productIds: string[] }

export async function askAssistant(
  input: AssistantInput,
  env: Record<string, string | undefined> = process.env,
  fetchFn: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<AssistantResult> {
  const base = env.AI_SERVICE_URL?.replace(/\/+$/, "")
  if (!base) return fail("assistant_not_configured", 503, "The shopping assistant is not available right now.")

  const configuredTimeout = Number(env.AI_SERVICE_TIMEOUT_MS)
  const timeoutMs = Number.isFinite(configuredTimeout) && configuredTimeout >= 1000 && configuredTimeout <= 60_000 ? configuredTimeout : DEFAULT_TIMEOUT_MS
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  const requestSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal
  let res: Response
  try {
    const payload: AgentRunRequest = {
      message: input.message,
      history: input.history,
    }
    if (input.sessionId) payload.session_id = input.sessionId
    const context = toServiceContext(input.context)
    if (context) payload.context = context
    if (input.budgetDollars !== undefined) payload.max_budget_dollars = input.budgetDollars
    res = await fetchFn(`${base}/v1/agent/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(env.AI_SERVICE_TOKEN ? { "X-Internal-Token": env.AI_SERVICE_TOKEN } : {}) },
      body: JSON.stringify(payload),
      signal: requestSignal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
    return timedOut
      ? fail("assistant_timeout", 504, "The assistant took too long to answer. Please try again.")
      : fail("assistant_unavailable", 503, "The shopping assistant is not available right now.")
  }

  if (res.status === 429) return fail("assistant_busy", 429, "The assistant is busy right now. Please try again in a minute.")
  if (res.status === 504) return fail("assistant_timeout", 504, "The assistant took too long to answer. Please try again.")
  if (res.status >= 500) return fail("assistant_unavailable", 503, "The shopping assistant is not available right now.")
  if (!res.ok) return fail("assistant_error", 502, "The assistant could not answer this request.")

  const data: unknown = await res.json().catch(() => null)
  if (!isRecord(data) || (data.status !== "answered" && data.status !== "step_limit" && data.status !== "failed") || typeof data.answer !== "string") {
    return fail("assistant_error", 502, "The assistant could not answer this request.")
  }
  const trace = Array.isArray(data.tool_trace) ? data.tool_trace.filter(isRecord).map(item => ({
    tool: typeof item.tool === "string" ? item.tool : "unknown",
    inputs: isRecord(item.inputs) ? item.inputs : {},
    resultSummary: typeof item.result_summary === "string" ? item.result_summary : "Completed tool call.",
    productIds: Array.isArray(item.product_ids) ? item.product_ids.filter((id): id is string => typeof id === "string") : [],
    ok: item.ok !== false,
  })) : []
  const recommendedProductIds = Array.isArray(data.recommended_product_ids) ? data.recommended_product_ids.filter((id): id is string => typeof id === "string") : []
  const cards = Array.isArray(data.cards) ? data.cards.flatMap((card): AssistantCard[] => {
    if (!isRecord(card) || typeof card.id !== "string" || typeof card.name !== "string" || typeof card.price_cents !== "number" || typeof card.stock !== "number") return []
    return [{ id: card.id, name: card.name, priceCents: card.price_cents, stock: card.stock, inStock: card.in_stock !== false && card.stock > 0 }]
  }) : []
  const answerPath = data.answer_path === "llm" || data.answer_path === "deterministic" ? data.answer_path : undefined
  const sessionId = typeof data.session_id === "string" ? data.session_id : undefined
  return {
    ok: true,
    status: data.status,
    answer: guardEnglishAnswer(data.answer),
    toolTrace: trace,
    recommendedProductIds,
    ...(answerPath ? { answerPath } : {}),
    ...(sessionId ? { sessionId } : {}),
    ...(cards.length ? { cards } : {}),
    ...(Array.isArray(data.actions) && data.actions.length ? { actions: data.actions.filter(isRecord).flatMap((x): ProposedAction[] =>
      (x.type === "add_to_cart" || x.type === "compare") && Array.isArray(x.product_ids) ? [{ type: x.type, productIds: x.product_ids.filter((id): id is string => typeof id === "string").slice(0, 4) }] : []) } : {}),
  }
}
