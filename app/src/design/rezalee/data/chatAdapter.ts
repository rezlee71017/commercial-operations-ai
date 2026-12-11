/**
 * Catalog-aware shopping assistant adapter.
 *
 * Primary mode: the same-origin /api/assistant endpoint.
 * If the API or provider is unavailable, deterministic catalog matching is used.
 * Product facts and action identifiers always come from the local catalog objects.
 */

import type { ChatRequest, ChatResponse, MerchantProduct } from "../types"
import { products as demoProducts } from "./demo"
import { trackEvent } from "./events"
import { buildProductReasons } from "./recommendations"

let previousRequest = ""
const money = (n: number) => `$${(n / 100).toFixed(n % 100 ? 2 : 0)}`

/** Whole-word (or multi-word phrase) match. Avoids "led" matching inside "folded", "mic" inside unrelated tokens, etc. */
function hasWord(haystack: string, needle: string): boolean {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`, "i")
  return re.test(haystack)
}

export async function callAssistantApi(request: ChatRequest, signal?: AbortSignal, fetchFn: typeof fetch = fetch): Promise<string | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 20_000)
  const abort = () => controller.abort()
  signal?.addEventListener("abort", abort, { once: true })
  try {
    const response = await fetchFn("/api/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        message: request.message,
        history: (request.history ?? []).slice(-20),
        ...(request.context?.budgetDollars === undefined ? {} : { budgetDollars: request.context.budgetDollars }),
        ...(request.context ? { context: request.context } : {}),
      }),
      signal: controller.signal,
    })
    if (!response.ok) return null
    const payload: unknown = await response.json().catch(() => null)
    if (!payload || typeof payload !== "object") return null
    const result = payload as { status?: unknown; answer?: unknown }
    if ((result.status !== "answered" && result.status !== "step_limit") || typeof result.answer !== "string" || !result.answer.trim()) return null
    return result.answer
  } catch {
    if (signal?.aborted) throw new DOMException("The request was stopped", "AbortError")
    return null
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener("abort", abort)
  }
}

function deterministicMatch(request: ChatRequest, catalog: MerchantProduct[]): ChatResponse {
  trackEvent({ type: "ask", query: request.message })
  const isFollowUp = /cheaper|with |under \$|compare|more battery|better specs|another|else/i.test(request.message)
  const effectiveMessage = isFollowUp && previousRequest ? `${previousRequest} ${request.message}` : request.message
  previousRequest = effectiveMessage
  const q = effectiveMessage.toLowerCase()

  const budgetMatch = q.match(/(?:under|below|max(?:imum)?|budget(?: of)?|less than|to)\s*\$?\s*(\d+(?:\.\d+)?)/)
  const budget = budgetMatch ? Math.round(Number(budgetMatch[1]) * 100) : request.context?.budgetDollars === undefined ? undefined : Math.round(request.context.budgetDollars * 100)

  const brands = [...new Set(catalog.map(p => p.brand.toLowerCase()))]
  const brand = brands.find(b => hasWord(q, b)) ?? brands.find(b => request.context?.preferredBrands.some(preferred => preferred.toLowerCase() === b))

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
  let kind = ""
  for (const [k, words] of Object.entries(kindMap)) {
    if (words.some(w => hasWord(q, w))) {
      kind = k
      break
    }
  }

  const categoryHint = catalog.find(p => hasWord(q, p.category.toLowerCase().split(" ")[0]))?.category ?? catalog.find(p => request.context?.preferredCategories.some(preferred => preferred.toLowerCase() === p.category.toLowerCase()))?.category
  const wantsPortableWork = /portable work|work setup|remote.?work|desk setup|workspace/i.test(q)
  const wantsCompare = hasWord(q, "compare")

  let candidates = [...catalog]
  if (brand) candidates = candidates.filter(p => p.brand.toLowerCase() === brand)
  if (kind) candidates = candidates.filter(p => p.kind.toLowerCase().includes(kind) || kind.includes(p.kind.toLowerCase()))
  if (categoryHint && !kind) candidates = candidates.filter(p => p.category === categoryHint)

  if (wantsPortableWork) {
    const preferred = ["Laptops", "Keyboards", "Mice", "Docks and hubs", "Laptop sleeves", "Stands", "Power banks", "Chargers"]
    candidates = candidates.filter(p => preferred.some(k => p.kind.includes(k) || k.includes(p.kind)) || p.category === "Computing & Workspace" || p.category === "Travel & Portable Tech")
  }

  const specTerms = ["anc", "65 w", "100 w", "4k", "2k", "5g", "wireless", "bluetooth", "usb-c", "wifi 6", "gan", "ipx"]
  const specs = specTerms.filter(t => hasWord(q, t))
  for (const term of specs) {
    candidates = candidates.filter(p => hasWord(`${Object.values(p.specs).join(" ")} ${p.name}`.toLowerCase(), term))
  }
  const matchingCandidates = candidates
  if (budget !== undefined) candidates = candidates.filter(p => p.priceCents <= budget)

  if (/cheaper|lower price|less expensive/.test(q)) {
    candidates.sort((a, b) => a.priceCents - b.priceCents)
  } else {
    candidates.sort((a, b) => (b.stock > 0 ? 1 : 0) - (a.stock > 0 ? 1 : 0) || a.priceCents - b.priceCents)
  }

  const available = candidates.filter(p => p.stock > 0).slice(0, 4)
  const messageId = `msg-${Date.now()}`

  if (!available.length) {
    const overBudget = budget === undefined ? [] : matchingCandidates.filter(product => product.stock > 0 && product.priceCents > budget).sort((a, b) => a.priceCents - b.priceCents).slice(0, 4)
    if (budget !== undefined && overBudget.length) {
      const reasons = Object.fromEntries(overBudget.map(product => [product.id, buildProductReasons(product, {
        budgetCents: budget,
        ...(brand ? { preferredBrand: brand } : {}),
        ...(kind ? { productKind: kind } : {}),
        matchedSpecs: specs,
      }).join(" · ")]))
      return {
        messageId,
        blocks: [
          { type: "text", text: `I couldn't find an in-stock match within ${money(budget)}. These are the closest in-stock catalog options, and each is above your stated budget.` },
          { type: "product_cards", productIds: overBudget.map(product => product.id), reasons },
          { type: "clarifying_question", question: "Would you like to adjust your budget or relax another requirement?", answers: ["Show cheaper alternatives", "Increase my budget", "Relax my specifications"] },
        ],
        usedProductIds: overBudget.map(product => product.id),
        needsInput: true,
      }
    }
    trackEvent({ type: "no_match", query: request.message })
    const alts = candidates.slice(0, 3).map(p => p.id)
    return {
      messageId,
      blocks: [
        {
          type: "no_match",
          text: "I couldn't find an in-stock product that satisfies every recorded constraint. Here are nearby catalog alternatives; their compatibility is not assumed.",
          alternativeIds: alts,
        },
      ],
      usedProductIds: alts,
      needsInput: true,
    }
  }

  const reasons = Object.fromEntries(
    available.map(product => [product.id, buildProductReasons(product, {
      ...(budget === undefined ? {} : { budgetCents: budget }),
      ...(brand ? { preferredBrand: brand } : {}),
      ...(kind ? { productKind: kind } : {}),
      matchedSpecs: specs,
    }).join(" · ")]),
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
      }
    }
  }

  const intro =
    wantsPortableWork
      ? `I found ${available.length} in-stock catalog options that fit a portable work setup${budget !== undefined ? ` and the stated budget` : ""}. These are catalog-grounded suggestions, not live AI research. I'll only mark compatibility as confirmed when the catalog explicitly records it.`
      : `I found ${available.length} in-stock option(s)${budget !== undefined ? ` within ${money(budget)}` : ""} using the catalog data. Compatibility is only confirmed where the catalog explicitly records it.`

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
  }
}

/**
 * Run the shopping assistant against the provided catalog.
 * Callers should pass the live catalog from getProducts() so API and demo sources stay consistent.
 * When catalog is omitted, the local synthetic demo catalog is used (tests / fallback).
 */
export async function sendMessage(request: ChatRequest, catalog: MerchantProduct[] = demoProducts, signal?: AbortSignal, fetchFn: typeof fetch = fetch): Promise<ChatResponse> {
  const remote = await callAssistantApi(request, signal, fetchFn)
  if (remote) {
    const grounded = deterministicMatch(request, catalog)
    const blocks = grounded.blocks.filter(block => block.type !== "text")
    return { ...grounded, blocks: [{ type: "text", text: remote }, ...blocks], source: "ai" }
  }
  const offline = deterministicMatch(request, catalog)
  return { ...offline, source: "offline" }
}

/** Exported for unit tests */
export const _test = { hasWord, deterministicMatch, callAssistantApi }
