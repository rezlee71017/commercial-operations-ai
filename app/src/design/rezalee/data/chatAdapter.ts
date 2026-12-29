/**
 * Catalog-aware shopping assistant adapter.
 *
 * Calls the same-origin Next.js assistant bridge. The bridge keeps service credentials
 * server-side; this adapter falls back to deterministic catalog matching on any remote failure.
 * Prices, stock and compatibility shown in the UI always come from catalog records.
 */

import { comparableSpecKeys } from "./compare"
import type { ChatRequest, ChatResponse, MerchantProduct } from "../types"
import { products as demoProducts } from "./demo"
import { trackEvent } from "./events"
import { findSlots, normalize, slotById } from "./taxonomy"
import { parseBudgetCents } from "./understand"

const previousRequestBySession = new Map<string, string>()
const money = (n: number) => `$${(n / 100).toFixed(n % 100 ? 2 : 0)}`

const AI_ENDPOINT = "/api/assistant"
const REQUEST_TIMEOUT_MS = 48_000

/** Whole-word (or multi-word phrase) match. Avoids "led" matching inside "folded", "mic" inside unrelated tokens, etc. */
function hasWord(haystack: string, needle: string): boolean {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`, "i")
  return re.test(haystack)
}

export type ChatAdapterOptions = { fetchFn?: typeof fetch; signal?: AbortSignal; timeoutMs?: number }

type AssistantApiResponse = {
  status?: unknown
  answer?: unknown
  recommendedProductIds?: unknown
  toolTrace?: unknown
  actions?: unknown
}

function productReasons(product: MerchantProduct, request: ChatRequest): string {
  const reasons: string[] = []
  const budget = request.context?.budgetCents
  if (budget !== undefined) reasons.push(product.priceCents <= budget ? `Within your ${money(budget)} budget` : `${money(product.priceCents - budget)} over your stated budget`)
  if (request.context?.preferredBrands?.some(brand => brand.toLowerCase() === product.brand.toLowerCase())) reasons.push(`Your stated brand preference: ${product.brand}`)
  if (request.context?.preferredCategories?.some(category => category.toLowerCase() === product.category.toLowerCase())) reasons.push(`Your stated category: ${product.category}`)
  if (product.isSynthetic) reasons.push("Demo stock, rechecked when quoting.")
  else if (product.stock > 0) reasons.push(`Catalog stock: ${product.stock} available`)
  const spec = Object.entries(product.specs).slice(0, 2).map(([key, value]) => `${key}: ${value}`)
  reasons.push(...spec)
  return reasons.slice(0, 3).join(" · ") || "Relevant catalog match; review recorded specifications and limitations."
}

/** One budget reader for the whole store (see understand.ts), so chat and commands never disagree. */
export function extractStatedBudgetCents(message: string): number | undefined {
  return parseBudgetCents(message)
}

/** The product type being asked for. "a monitor for my laptop" asks for a monitor, not a laptop. */
function requestedSlot(q: string): string | undefined {
  const text = normalize(q)
  const found = findSlots(text)
  const owned = /\b(?:for|with|to|on) (?:my|a|an|the)\s+$/
  return (found.find(match => !owned.test(text.slice(0, match.index))) ?? found[0])?.slot
}

export function buildProductReasons(products: MerchantProduct[], productIds: string[], request: ChatRequest): Record<string, string> {
  const byId = new Map(products.map(product => [product.id, product]))
  return Object.fromEntries(productIds.flatMap(id => {
    const product = byId.get(id)
    return product ? [[id, productReasons(product, request)]] : []
  }))
}

// Only an explicit "something else" request may hide products that were already shown.
const isRefinement = (message: string) => /\b(cheaper|lower price|less expensive|better|another|different|alternative|other option)\b/i.test(message)

// The server bounds each identifier list to 20; keep the newest ones on the wire.
function wireContext(context: ChatRequest["context"]) {
  if (!context) return context
  return {
    ...context,
    ...(context.viewedIds ? { viewedIds: context.viewedIds.slice(0, 20) } : {}),
    ...(context.rejectedProductIds ? { rejectedProductIds: context.rejectedProductIds.slice(-20) } : {}),
    ...(context.shownProductIds ? { shownProductIds: context.shownProductIds.slice(-20) } : {}),
  }
}

// Answers a comparison of the customer's own selection from recorded catalog fields.
function compareSelection(request: ChatRequest, catalog: MerchantProduct[]): ChatResponse | null {
  const asked = request.context?.scenario === "comparison" || /\bcompare (?:these|the selected|my selected)\b/i.test(request.message)
  if (!asked) return null
  const selected = (request.context?.comparedIds ?? []).flatMap(id => catalog.filter(product => product.id === id)).slice(0, 4)
  if (selected.length < 2) return null
  const byPrice = [...selected].sort((a, b) => a.priceCents - b.priceCents)
  const low = byPrice[0]
  const high = byPrice[byPrice.length - 1]
  const differing = comparableSpecKeys(selected, true).slice(0, 4)
  const lines = [
    `Comparing ${selected.map(product => product.name).join(", ")}.`,
    low.priceCents === high.priceCents ? "Their listed prices are the same." : `${low.name} has the lowest listed price (${money(low.priceCents)}); ${high.name} the highest (${money(high.priceCents)}).`,
    differing.length ? `Recorded differences: ${differing.join(", ")}.` : "No differing shared specifications are recorded.",
    ...selected.map(product => `${product.name} trade-off: ${product.limitation}`),
  ]
  const ids = selected.map(product => product.id)
  return {
    messageId: `msg-${Date.now()}`,
    blocks: [{ type: "text", text: lines.join("\n") }, { type: "comparison_table", productIds: ids }],
    usedProductIds: ids,
    offlineFallback: true,
    suggestions: ["Show a cheaper option", "What goes well with these?"],
  }
}

function mapAssistantResponse(data: AssistantApiResponse, request: ChatRequest, catalog: MerchantProduct[]): ChatResponse | null {
  if ((data.status !== "answered" && data.status !== "step_limit") || typeof data.answer !== "string") return null
  const ids = Array.isArray(data.recommendedProductIds)
    ? [...new Set(data.recommendedProductIds.filter((id): id is string => typeof id === "string" && catalog.some(product => product.id === id) && !request.context?.rejectedProductIds?.includes(id) && !(isRefinement(request.message) && request.context?.shownProductIds?.includes(id))))].slice(0, 8)
    : []
  const toolTrace = Array.isArray(data.toolTrace) ? data.toolTrace.flatMap(item => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return []
    const trace = item as Record<string, unknown>
    return [{
      tool: typeof trace.tool === "string" ? trace.tool : "catalog_lookup",
      inputs: typeof trace.inputs === "object" && trace.inputs !== null && !Array.isArray(trace.inputs) ? trace.inputs as Record<string, unknown> : {},
      resultSummary: typeof trace.resultSummary === "string" ? trace.resultSummary : "Completed catalog lookup.",
      productIds: Array.isArray(trace.productIds) ? trace.productIds.filter((id): id is string => typeof id === "string" && catalog.some(product => product.id === id)) : [],
      ok: trace.ok !== false,
    }]
  }) : []
  const blocks: ChatResponse["blocks"] = [{ type: "text", text: data.answer }]
  if (ids.length) blocks.push({ type: "product_cards", productIds: ids, reasons: buildProductReasons(catalog, ids, request) })
  return {
    messageId: `msg-${Date.now()}`,
    blocks,
    usedProductIds: ids,
    toolTrace,
    suggestions: ids.length > 1 ? ["Compare these options", "Show a cheaper option", "What goes well with this?"] : ["Show a cheaper option", "Compare alternatives", "What goes well with this?"],
  }
}

async function callRealAI(request: ChatRequest, catalog: MerchantProduct[], options: ChatAdapterOptions): Promise<ChatResponse | null> {
  if (options.signal?.aborted) throw new DOMException("The request was cancelled", "AbortError")
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS)
  const abortFromCaller = () => controller.abort()
  options.signal?.addEventListener("abort", abortFromCaller, { once: true })
  try {
    const res = await (options.fetchFn ?? fetch)(AI_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        sessionId: request.sessionId,
        message: request.message,
        history: (request.history ?? []).slice(-12),
        context: wireContext(request.context),
      }),
      signal: controller.signal,
    })
    if (!res.ok) {
      if (request.context?.scenario !== "agent") return null
      const body = await res.json().catch(() => null) as { error?: unknown } | null
      return { messageId: `msg-${Date.now()}`, blocks: [{ type: "error", text: typeof body?.error === "string" ? body.error : "The live agent is unavailable." }], usedProductIds: [] }
    }
    const data: unknown = await res.json().catch(() => null)
    if (typeof data !== "object" || data === null || Array.isArray(data)) return null
    // In live agent mode the customer must see why the agent failed, not silent catalog rules.
    const failed = data as AssistantApiResponse
    if (request.context?.scenario === "agent" && failed.status === "failed" && typeof failed.answer === "string") {
      return { messageId: `msg-${Date.now()}`, blocks: [{ type: "error", text: failed.answer }], usedProductIds: [] }
    }
    const mapped = mapAssistantResponse(data as AssistantApiResponse, request, catalog)
    const actions = (data as AssistantApiResponse).actions
    return mapped && Array.isArray(actions) ? { ...mapped, actions: actions as ChatResponse["actions"] } : mapped
  } catch (error) {
    if (options.signal?.aborted) throw error
    return null
  } finally {
    clearTimeout(timeout)
    options.signal?.removeEventListener("abort", abortFromCaller)
  }
}

// Whole-word match: substring matching let "headphones" select "Phones".
const isKind = (productKind: string, kind: string) => hasWord(productKind.toLowerCase(), kind)

function deterministicMatch(request: ChatRequest, catalog: MerchantProduct[]): ChatResponse {
  const sessionId = request.sessionId?.trim()
  const previousRequest = sessionId ? previousRequestBySession.get(sessionId) ?? "" : ""
  const isFollowUp = /^(?:show a cheaper option|cheaper option|lower price|less expensive|better spec(?:ification)?s?|compare (?:these options|the options|alternatives)|what goes well with (?:this|these)|show accessories|show related products|raise my budget|change my requirements|more battery|another option|anything else|under \$\s*\d+(?:\.\d+)?|with (?:this|these|my current))/i.test(request.message.trim())
  const effectiveMessage = isFollowUp && previousRequest ? `${previousRequest} ${request.message}` : request.message
  if (sessionId) {
    previousRequestBySession.delete(sessionId)
    previousRequestBySession.set(sessionId, effectiveMessage)
    if (previousRequestBySession.size > 200) previousRequestBySession.delete(previousRequestBySession.keys().next().value!)
  }
  const q = effectiveMessage.toLowerCase()

  // The newest message wins over a budget carried from an earlier turn.
  const budget = parseBudgetCents(request.message) ?? parseBudgetCents(effectiveMessage) ?? request.context?.budgetCents

  const brands = [...new Set(catalog.map(p => p.brand.toLowerCase()))]
  const brand = brands.find(b => hasWord(q, b)) ?? request.context?.preferredBrands?.map(value => value.toLowerCase()).find(value => brands.includes(value))

  const kindMap: Record<string, string[]> = {
    headphones: ["headphones"],
    earbuds: ["earbuds", "buds"],
    chargers: ["charger", "chargers", "gan"],
    "power banks": ["power bank", "powerbank", "battery pack"],
    keyboards: ["keyboard", "keyboards"],
    mice: ["mouse", "mice", "trackball"],
    microphones: ["mic", "microphone", "microphones"],
    cameras: ["camera", "cameras", "webcam"],
    "smart cameras": ["security cam", "doorbell", "indoor cam", "outdoor cam"],
    routers: ["router", "mesh", "wifi"],
    lighting: ["light", "softbox", "ring light", "led"],
    laptops: ["laptop", "laptops", "notebook"],
    speakers: ["speaker", "speakers", "soundbar"],
    "fitness bands": ["band", "fitness", "tracker"],
    smartwatches: ["watch", "smartwatch"],
  }
  // The shared store vocabulary first; the word list above covers looser phrasing it does not have.
  const slotId = requestedSlot(q)
  const slotKinds = slotId ? slotById(slotId)?.kinds ?? [] : []
  let kind = ""
  for (const [k, words] of slotKinds.length ? [] : Object.entries(kindMap)) {
    if (words.some(w => hasWord(q, w))) {
      kind = k
      break
    }
  }

  const categoryHint = catalog.find(p => hasWord(q, p.category.toLowerCase().split(" ")[0]))?.category ?? catalog.find(p => request.context?.preferredCategories?.some(value => value.toLowerCase() === p.category.toLowerCase()))?.category
  const wantsPortableWork = /portable work|work setup|remote.?work|desk setup|workspace/i.test(q)
  const wantsCompare = hasWord(q, "compare")

  const rejectedIds = new Set(request.context?.rejectedProductIds ?? [])
  let candidates = catalog.filter(product => !rejectedIds.has(product.id))
  if (budget !== undefined) candidates = candidates.filter(p => p.priceCents <= budget)
  const shownIds = new Set(request.context?.shownProductIds ?? [])
  const anchorId = [...shownIds].at(-1)
  const anchor = catalog.find(product => product.id === anchorId)
  const refinement = /\b(cheaper|lower price|less expensive|better|another|different|alternative|other option)\b/.test(q)
  if (refinement && anchor) {
    candidates = candidates.filter(product => product.kind === anchor.kind && !shownIds.has(product.id))
    if (/\b(cheaper|lower price|less expensive)\b/.test(q)) candidates = candidates.filter(product => product.priceCents < anchor.priceCents)
  }
  if (brand) candidates = candidates.filter(p => p.brand.toLowerCase() === brand)
  if (slotKinds.length) candidates = candidates.filter(p => slotKinds.includes(p.kind))
  if (kind) candidates = candidates.filter(p => isKind(p.kind, kind))
  if (categoryHint && !kind && !slotKinds.length) candidates = candidates.filter(p => p.category === categoryHint)

  if (wantsPortableWork) {
    const preferred = ["Laptops", "Keyboards", "Mice", "Docks and hubs", "Laptop sleeves", "Stands", "Power banks", "Chargers"]
    candidates = candidates.filter(p => preferred.some(k => p.kind.includes(k) || k.includes(p.kind)) || p.category === "Computing & Workspace" || p.category === "Travel & Portable Tech")
  }

  const specTerms = ["anc", "65 w", "100 w", "4k", "2k", "5g", "wireless", "bluetooth", "usb-c", "wifi 6", "gan", "ipx"]
  const specs = specTerms.filter(t => hasWord(q, t))
  for (const term of specs) {
    candidates = candidates.filter(p => hasWord(`${Object.values(p.specs).join(" ")} ${p.name}`.toLowerCase(), term))
  }

  if (/cheaper|lower price|less expensive/.test(q)) {
    candidates.sort((a, b) => a.priceCents - b.priceCents)
  } else if (/\b(better|higher tier|premium)\b/.test(q)) {
    candidates.sort((a, b) => b.priceCents - a.priceCents || a.id.localeCompare(b.id))
  } else {
    candidates.sort((a, b) => (a.isSynthetic || b.isSynthetic ? 0 : (b.stock > 0 ? 1 : 0) - (a.stock > 0 ? 1 : 0)) || a.priceCents - b.priceCents)
  }

  const available = candidates.filter(p => p.isSynthetic || p.stock > 0).slice(0, 3)
  const messageId = `msg-${Date.now()}`

  if (!available.length) {
    trackEvent({ type: "no_match", query: request.message })
    const alts = candidates.slice(0, 3).map(p => p.id)
    return {
      messageId,
      blocks: [
        {
          type: "no_match",
          text: refinement && anchor
        ? `I couldn't find a different ${anchor.kind.toLowerCase()} in the catalog that meets the same constraints${/cheaper|lower price|less expensive/.test(q) ? " at a lower listed price" : ""}. I won't repeat the products already shown or invent an alternative.`
        : "I couldn't find a catalog product that satisfies every recorded constraint. Here are nearby catalog alternatives; their compatibility and current availability are not assumed.",
          alternativeIds: alts,
        },
      ],
      usedProductIds: alts,
      needsInput: true,
      offlineFallback: true,
      suggestions: ["Raise my budget", "Show related products", "Change my requirements"],
    }
  }

  const reasons = Object.fromEntries(
    available.map(p => [
      p.id,
      [
        budget !== undefined && p.priceCents <= budget ? `Within your ${money(budget)} budget` : null,
        brand && p.brand.toLowerCase() === brand ? `Brand: ${p.brand}` : null,
        slotKinds.includes(p.kind) || (kind && isKind(p.kind, kind)) ? `Product type: ${p.kind}` : null,
        p.isSynthetic ? "Demo stock, rechecked when quoting." : p.stock > 0 ? "Currently listed as available" : "Currently listed as unavailable",
        ...specs.filter(t => hasWord(Object.values(p.specs).join(" ").toLowerCase(), t)).map(t => `Includes ${t.toUpperCase()}`),
      ]
        .filter(Boolean)
        .join(" · ") || "Relevant catalog match; check the listed specifications and limitations.",
    ]),
  )

  if (wantsCompare && available.length > 1) {
    const sameType = available.filter(p => p.kind === available[0].kind).slice(0, 3)
    if (sameType.length > 1) {
      return {
        messageId,
        blocks: [
          { type: "text", text: "Here is a same-type comparison using only the recorded catalog fields." },
          { type: "comparison_table", productIds: sameType.map(p => p.id) },
        ],
        usedProductIds: sameType.map(p => p.id),
        offlineFallback: true,
        suggestions: ["Show a cheaper option", "What goes well with these?"],
      }
    }
  }

  const intro =
    wantsPortableWork
      ? `I found ${available.length} catalog options for a portable work setup${budget !== undefined ? ` within the stated budget` : ""}. Current availability is checked by the server when quoting; compatibility is only confirmed where the catalog explicitly records it.`
      : refinement && anchor
        ? `Here are different ${anchor.kind.toLowerCase()} options not shown earlier${/cheaper|lower price|less expensive/.test(q) ? ", with a lower listed price" : /better|higher tier|premium/.test(q) ? ". Sorted toward higher listed-price tiers; that does not prove better performance" : ""}.`
        : `I found ${available.length} catalog option(s)${budget !== undefined ? ` within ${money(budget)}` : ""}. Current availability is checked by the server when quoting; compatibility is only confirmed where the catalog explicitly records it.`

  return {
    messageId,
    blocks: [
      { type: "text", text: intro },
      { type: "product_cards", productIds: available.map(p => p.id), reasons },
      ...(available.length > 1
        ? [{ type: "clarifying_question" as const, question: "What matters most in the next step?", answers: ["Lower price", "Better specifications", "Compare these options", "Show accessories"] }]
        : []),
    ],
    usedProductIds: available.map(p => p.id),
    offlineFallback: true,
    suggestions: ["Show a cheaper option", "Compare these options", "What goes well with this?"],
  }
}

/**
 * Run the shopping assistant against the provided catalog.
 * Callers should pass the live catalog from getProducts() so API and demo sources stay consistent.
 * When catalog is omitted, the local synthetic demo catalog is used (tests / fallback).
 */
export async function sendMessage(
  request: ChatRequest,
  catalog: MerchantProduct[] = demoProducts,
  options: ChatAdapterOptions = {},
): Promise<ChatResponse> {
  const remote = await callRealAI(request, catalog, options)
  if (remote) return remote
  if (options.signal?.aborted) throw new DOMException("The request was cancelled", "AbortError")
  return compareSelection(request, catalog) ?? deterministicMatch(request, catalog)
}

/** Exported pure helpers for unit tests. */
export const _test = { hasWord, deterministicMatch, previousRequestBySession, clearSession: (sessionId: string) => previousRequestBySession.delete(sessionId) }
