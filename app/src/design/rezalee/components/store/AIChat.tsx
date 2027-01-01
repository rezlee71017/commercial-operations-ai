"use client"

import { FlowSteps, send as sendPost, Stars } from "../shared/Community"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { ChatResponse, MerchantProduct } from "../../types"
import { extractStatedBudgetCents, sendMessage } from "../../data/chatAdapter"
import { runSkill } from "../../data/ai-skills"
import { buildGoalBundle } from "../../data/bundle-builder"
import { trackEvent } from "../../data/events"
import { productFallback } from "../../data/productImages"
import { bundle, money } from "../../data/api"
import { usePersistedState } from "../../hooks/usePersistedState"
import { isAssistantState, type AssistantMessage, type AssistantMemory, type AssistantState } from "../../data/persistence"
import { Modal, Photo, Wordmark } from "../shared/UI"
import { CompareView, ProductDetail } from "./ShoppingTools"
import { CopyButton } from "./ShopExtras"
import Icon from "../shared/Icon"
import { CartReviewCard, CompareCard } from "./ActionCards"
import { AddToCart } from "../shared/AddToCart"
import { parseChatAction, type ChatAction } from "../../data/chat-actions"
import { MissionBoard } from "../mission/Mission"
import { withNeed, withOwned, withoutNeed, type Mission } from "../../data/mission"
import { findSlots, normalize } from "../../data/taxonomy"
import { answerQuestion } from "../../data/answers"
import { modelAction } from "../../data/intent-model"
import { describeMemory, type MemoryPatch, type ShopperMemory } from "../../data/memory"
import { planMission } from "../../data/mission"
import type { Offer } from "../../../../core/offers"
import { SalePrice } from "../shared/Ribbon"

type Msg = AssistantMessage
const EMPTY_MEMORY: AssistantMemory = { preferredCategories: [], preferredBrands: [] }

const WELCOME: Msg = {
  id: "welcome",
  role: "assistant",
  text: "Hi, I'm Rezalee's shopping assistant. Tell me what you're trying to accomplish, your budget, or the products you're considering. I'll work from the current catalog and clearly distinguish confirmed compatibility from unknown details.",
}

const INITIAL_ASSISTANT_STATE: AssistantState = {
  activeId: "welcome-conversation",
  conversations: [{ id: "welcome-conversation", title: "New shopping conversation", updatedAt: 0, messages: [WELCOME] }],
  projectIds: [],
  projectIdsByConversationId: {},
  memoryByConversationId: {},
  viewedIds: [],
  viewedIdsByConversationId: {},
  rejectedProductIdsByConversationId: {},
}

const PROMPTS = [
  "Analyze my cart",
  "Good, better, best headphones",
  "Gift under $100",
  "Shopping list: mouse, keyboard, monitor",
  "Compare 2 phones",
  "Build a portable work setup",
  "What goes well with my cart?",
  "What can you do?",
]

const CATEGORIES = [
  { label: "Discover products", prompt: "Help me discover products that fit my needs" },
  { label: "Compare options", prompt: "Help me compare the best matching options" },
  { label: "Build a bundle", prompt: "Build a compatible bundle for my goal and budget" },
]

function makeConversation(id: string): AssistantState["conversations"][number] {
  return { id, title: "New shopping conversation", updatedAt: Date.now(), messages: [WELCOME] }
}

function excludeRejectedProducts(response: ChatResponse, rejectedIds: string[]): ChatResponse {
  const rejected = new Set(rejectedIds)
  if (!rejected.size) return response
  const blocks: ChatResponse["blocks"] = []
  for (const block of response.blocks) {
    if (block.type === "product_cards" || block.type === "comparison_table") {
      const productIds = block.productIds.filter(id => !rejected.has(id))
      if (productIds.length && (block.type !== "comparison_table" || productIds.length > 1)) blocks.push({ ...block, productIds })
    } else blocks.push(block)
  }
  const usedProductIds = response.usedProductIds.filter(id => !rejected.has(id))
  if (response.usedProductIds.length && !usedProductIds.length) blocks.push({ type: "text", text: "I left out products you marked as not interested in. Let's look at a different option." })
  return { ...response, blocks, usedProductIds }
}

function PromptChips({ disabled, onPick }: { disabled: boolean; onPick: (prompt: string) => void }) {
  return <>{CATEGORIES.map(category => <button key={category.label} onClick={() => onPick(category.prompt)} disabled={disabled} className="min-h-10 rounded-full border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 text-xs font-medium transition hover:border-[var(--rz-orange)] hover:text-[var(--rz-orange)] disabled:opacity-50">{category.label}</button>)}</>
}

export default function AIChat({
  products,
  cartCount,
  cartPending,
  pendingIds,
  cartLines,
  initialProductId = "",
  initialContext,
  onAddToCart,
  onSetQty,
  onAddItems,
  onClearCart,
  mission,
  onMission,
  onOwn,
  shopper,
  ownedIds = [],
  onRemember,
  onOpenMemory,
  offers,
  onAddBundle,
  onCompare,
  onShareCompare,
  onOpenCart,
  selectedCompareIds,
  onShop,
  initialMessage = "",
  onInitialMessageHandled,
  darkTheme,
  themeMode,
  onSetTheme,
}: {
  products: MerchantProduct[]
  cartCount: number
  cartPending: boolean
  pendingIds: string[]
  cartLines: Array<{ productId: string; qty: number; unitPriceCents: number }>
  initialProductId?: string
  initialContext?: { comparedIds?: string[]; scenario?: string }
  onAddToCart: (id: string, openCart?: boolean, qty?: number) => Promise<boolean> | boolean
  onSetQty: (id: string, qty: number) => Promise<boolean>
  onAddItems: (items: Array<{ productId: string; qty: number }>) => Promise<boolean> | boolean
  onClearCart: () => void
  mission: Mission | null
  onMission: (mission: Mission | null) => void
  onOwn: (slot: string) => void
  shopper: ShopperMemory
  ownedIds?: string[]
  onRemember: (patch: MemoryPatch) => void
  onOpenMemory: () => void
  offers: Offer[]
  onAddBundle: (proposal: { items: Array<{ productId: string; qty: number }>; discountPct: number; explanation: string }) => Promise<boolean> | boolean
  onCompare: (id: string) => void
  onShareCompare: () => Promise<boolean>
  onOpenCart: () => void
  selectedCompareIds: string[]
  onShop: () => void
  initialMessage?: string
  onInitialMessageHandled?: () => void
  darkTheme: boolean
  themeMode: "light" | "dark" | "system"
  onSetTheme: (mode: "light" | "dark" | "system") => void
}) {
  const [assistant, setAssistant, assistantHydrated] = usePersistedState<AssistantState>("assistant", INITIAL_ASSISTANT_STATE, isAssistantState)
  const [memoryEnabled, setMemoryEnabled] = usePersistedState<boolean>("assistantMemoryEnabled", true, (value): value is boolean => typeof value === "boolean")
  const [aiServiceStatus, setAiServiceStatus] = useState<"checking" | "online" | "offline" | "not_configured">("checking")
  const [input, setInput] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [retryPrompt, setRetryPrompt] = useState("")
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyQuery, setHistoryQuery] = useState("")
  const [contextOpen, setContextOpen] = useState(false)
  const [renamingId, setRenamingId] = useState("")
  const [renameDraft, setRenameDraft] = useState("")
  const [compareNotice, setCompareNotice] = useState("")
  const [detailProductId, setDetailProductId] = useState("")
  const [compareOpen, setCompareOpen] = useState(false)
  const [preview, setPreview] = useState("")
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteQuery, setPaletteQuery] = useState("")
  const [hiddenNotice, setHiddenNotice] = useState("")
  const [usedSuggestions, setUsedSuggestions] = useState<ReadonlySet<string>>(() => new Set())
  const mountedRef = useRef(true)
  const bottomRef = useRef<HTMLDivElement>(null)
  const requestController = useRef<AbortController | null>(null)
  const busyRef = useRef(false)
  const byId = useMemo(() => new Map(products.map(product => [product.id, product])), [products])
  const palettePriceMatch = paletteQuery.match(/\bunder\s+\$?(\d+(?:\.\d{1,2})?)\b/i)
  const paletteTerm = paletteQuery.replace(/\bunder\s+\$?\d+(?:\.\d{1,2})?\b/i, "").trim()
  const paletteMatches = paletteQuery.trim() ? products.filter(product => (!paletteTerm || `${product.name} ${product.kind} ${product.brand} ${product.category}`.toLowerCase().includes(paletteTerm.toLowerCase())) && (!palettePriceMatch || product.priceCents <= Number(palettePriceMatch[1]) * 100)).slice(0, 5) : []
  const activeConversation = assistant.conversations.find(conversation => conversation.id === assistant.activeId)
    ?? assistant.conversations[0]
  const messages = useMemo(() => activeConversation?.messages ?? [WELCOME], [activeConversation?.messages])
  const activeProjectIds = assistant.projectIdsByConversationId?.[activeConversation?.id ?? ""] ?? (assistant.projectIdsByConversationId ? [] : assistant.projectIds)
  const projectItems = activeProjectIds.map(id => byId.get(id)).filter((product): product is MerchantProduct => Boolean(product))
  const projectTotal = projectItems.reduce((sum, product) => sum + product.priceCents, 0)
  const activeMemory: AssistantMemory = memoryEnabled ? assistant.memoryByConversationId?.[activeConversation?.id ?? ""] ?? EMPTY_MEMORY : EMPTY_MEMORY
  const [suggestionsFor, setSuggestionsFor] = useState(activeConversation?.id)
  if (suggestionsFor !== activeConversation?.id) {
    setSuggestionsFor(activeConversation?.id)
    setUsedSuggestions(new Set())
  }
  const activeViewedIds = useMemo(() => assistant.viewedIdsByConversationId?.[activeConversation?.id ?? ""] ?? (assistant.viewedIdsByConversationId ? [] : assistant.viewedIds ?? []), [assistant, activeConversation?.id])
  const activeRejectedIds = useMemo(() => assistant.rejectedProductIdsByConversationId?.[activeConversation?.id ?? ""] ?? [], [assistant, activeConversation?.id])
  const viewedItems = activeViewedIds.map(id => byId.get(id)).filter((product): product is MerchantProduct => Boolean(product))
  const cartItems = cartLines.map(line => ({ ...line, product: byId.get(line.productId) })).filter((line): line is { productId: string; qty: number; unitPriceCents: number; product: MerchantProduct } => Boolean(line.product))
  const cartTotalCents = cartItems.reduce((sum, line) => sum + line.unitPriceCents * line.qty, 0)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, busy])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setPaletteOpen(true) }
      if (event.key === "Escape") setPaletteOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  useEffect(() => {
    // Not aborted on unmount: in Next dev an abort here surfaced as an unhandled AbortError overlay.
    let active = true
    fetch("/api/assistant/status", { cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("status unavailable")
        const body: unknown = await response.json()
        const status = typeof body === "object" && body !== null && "status" in body ? body.status : null
        if (active) setAiServiceStatus(status === "online" || status === "offline" || status === "not_configured" ? status : "offline")
      })
      .catch(() => { if (active) setAiServiceStatus("offline") })
    return () => { active = false }
  }, [])

  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; requestController.current?.abort() } }, [])

  const updateConversation = useCallback((conversationId: string, update: (conversation: AssistantState["conversations"][number]) => AssistantState["conversations"][number]) => {
    setAssistant(current => ({
      ...current,
      conversations: current.conversations.map(conversation => conversation.id === conversationId ? update(conversation) : conversation),
    }))
  }, [setAssistant])

  const appendMessages = useCallback((conversationId: string, nextMessages: Msg[]) => {
    updateConversation(conversationId, conversation => ({
      ...conversation,
      messages: [...conversation.messages, ...nextMessages],
      updatedAt: Date.now(),
    }))
  }, [updateConversation])

  useEffect(() => { document.title = "AI Mode · Rezalee" }, [])

  const runAction = useCallback(async (conversationId: string, text: string, action: ChatAction, note?: string) => {
    const stamp = Date.now()
    const reply: Msg = { id: `a-${stamp}`, role: "assistant" }
    const name = (id: string) => byId.get(id)?.name ?? id
    busyRef.current = true
    setBusy(true)
    setInput("")
    setError("")
    updateConversation(conversationId, conversation => ({ ...conversation, title: conversation.title === "New shopping conversation" ? text.slice(0, 48) : conversation.title, updatedAt: stamp, messages: [...conversation.messages, { id: `u-${stamp}`, role: "user", text }] }))
    try {
      if (action.type === "add") {
        const lines: string[] = []
        if (action.items.length) {
          const added = await onAddItems(action.items)
          const list = action.items.map(item => `${item.qty > 1 ? `${item.qty} × ` : ""}${name(item.productId)}`).join(", ")
          lines.push(added ? `Done. I added ${list} to your cart.` : `I could not add ${list}. Check price and availability.`)
        }
        if (action.choose.length) {
          lines.push(`Several products match ${action.choose.map(c => `“${c.label}”${c.qty > 1 ? ` (you asked for ${c.qty})` : ""}`).join(" and ")}. Pick one below, or say “add the cheapest …”.`)
          reply.productIds = action.choose.flatMap(c => c.productIds).slice(0, 6)
        }
        if (action.notFound.length) lines.push(`I could not find ${action.notFound.map(q => `“${q}”`).join(", ")} in the catalog.`)
        reply.text = lines.join("\n")
      } else if (action.type === "remove") {
        for (const item of action.items) {
          const inCart = cartLines.filter(l => l.productId === item.productId).reduce((sum, l) => sum + l.qty, 0)
          await onSetQty(item.productId, item.qty === 0 ? 0 : Math.max(0, inCart - item.qty))
        }
        reply.text = [action.items.length ? `Done. I removed ${action.items.map(i => name(i.productId)).join(", ")} from your cart.` : "", action.notFound.length ? `I could not find ${action.notFound.map(q => `“${q}”`).join(", ")} in your cart.` : ""].filter(Boolean).join("\n")
      } else if (action.type === "set_qty") {
        const ok = await onSetQty(action.productId, action.qty)
        reply.text = ok ? `Done. ${name(action.productId)} is now ${action.qty} in your cart.` : "That quantity is not available."
      } else if (action.type === "clear_cart") {
        onClearCart()
        reply.text = "Done. Your cart is empty."
      } else if (action.type === "show_cart" || action.type === "checkout") {
        reply.text = action.type === "checkout" ? "I opened your cart. Review it and continue to the simulated checkout there." : "Here is your cart."
        onOpenCart()
      } else if (action.type === "compare") {
        reply.text = "Here they are side by side. Rows that differ are shown in bold."
        reply.comparisonIds = action.productIds
      } else if (action.type === "review_cart") {
        reply.text = cartLines.length ? "I checked your cart against the catalog." : "Your cart is empty. Add something and ask me again."
        reply.cartReview = cartLines.length > 0
      } else if (action.type === "mission") {
        onMission(action.mission)
        reply.text = "Here is a plan built from the catalog. Change the budget, swap items or tell me what you already own."
        reply.missionCard = true
      } else if (action.type === "mission_update") {
        if (mission) {
          const { patch } = action
          let next: Mission = { ...mission, ...(patch.budgetCents ? { budgetCents: patch.budgetCents } : {}), ...(patch.style ? { style: patch.style, picks: {} } : {}) }
          for (const slot of patch.own ?? []) { next = withOwned(next, slot); onOwn(slot) }
          for (const slot of patch.drop ?? []) next = withoutNeed(next, slot)
          for (const need of patch.need ?? []) next = withNeed(next, need.slot, need.qty)
          onMission(next)
          reply.text = "Updated your plan."
          reply.missionCard = true
        }
      } else if (action.type === "search") {
        reply.productIds = action.productIds
        reply.text = action.productIds.length ? "These match, from lowest to highest price." : `Nothing in the catalog matches${action.maxCents ? ` under ${money(action.maxCents)}` : ""}. Try a higher limit.`
      } else if (action.type === "remember") {
        onRemember(action.patch)
        const { patch } = action
        reply.text = patch.watch ? `I'm watching ${name(patch.watch[0].productId)}. You'll see an alert under “For you” when it ${patch.watch[0].kind === "stock" ? "is back in stock" : "gets cheaper"}.`
          : patch.unwatch ? `I stopped watching ${name(patch.unwatch[0])}.`
          : patch.like ? `Noted: you prefer ${patch.like.join(", ")}. Plans will use it where it makes the item.`
          : patch.avoid ? `Noted: I will leave ${patch.avoid.join(", ")} out of plans.`
          : patch.own ? "Noted. New plans will skip what you already have." : "Done."
      } else if (action.type === "show_memory") {
        const lines = describeMemory(shopper, products)
        reply.text = lines.length ? `${lines.join("\n")}\nYou can edit or remove any of this.` : "I have not saved anything about you yet."
        onOpenMemory()
      } else {
        reply.text = `I could not find “${action.query}” there. Try the product name as it is shown in the store.`
      }
      if (note) reply.text = `${reply.text ?? ""}\n${note}`
      appendMessages(conversationId, [reply])
    } finally {
      busyRef.current = false
      if (mountedRef.current) setBusy(false)
    }
  }, [byId, cartLines, mission, onAddItems, onSetQty, onClearCart, onOpenCart, onMission, onOwn, onRemember, onOpenMemory, shopper, products, updateConversation, appendMessages])

  // Commands run instantly from the built-in rules; everything else goes to the live agent when it is reachable.
  const liveAgent = aiServiceStatus === "online"
  const send = useCallback(async (value = input, contextOverrides: { comparedIds?: string[]; scenario?: string } = {}) => {
    const text = value.trim()
    if (!text || busyRef.current || !activeConversation) return
    trackEvent({ type: "ai_query", query: text })
    const conversationId = activeConversation.id
    const lastShown = [...activeConversation.messages].reverse().find(message => message.productIds?.length || message.comparisonIds?.length)
    const skill = runSkill(text, { products, cart: cartLines, shownIds: lastShown?.productIds ?? lastShown?.comparisonIds ?? [], budgetCents: activeMemory.budgetCents ?? shopper.budgetCents, ownedIds, ownedSlots: shopper.owned })
    if (skill) {
      const { addIds, saveIds, ...reply } = skill
      setInput("")
      if (saveIds) setAssistant(current => ({ ...current, projectIdsByConversationId: { ...(current.projectIdsByConversationId ?? {}), [conversationId]: [...new Set([...(current.projectIdsByConversationId?.[conversationId] ?? []), ...saveIds])] } }))
      appendMessages(conversationId, [{ id: `u-${Date.now()}`, role: "user", text }, { id: `a-${Date.now()}`, role: "assistant", ...reply, ...(addIds ? { proposed: [{ type: "add_to_cart" as const, productIds: addIds }] } : {}) }])
      return
    }
    const action = parseChatAction(text, { products, shownIds: lastShown?.productIds ?? lastShown?.comparisonIds ?? [], selectedIds: selectedCompareIds, cartIds: cartLines.map(line => line.productId), mission })
    if (action) { await runAction(conversationId, text, action); return }
    const planIds = mission ? planMission(mission, products, shopper).lines.map(line => line.product.id) : []
    const answer = answerQuestion(text, products, lastShown?.comparisonIds ?? lastShown?.productIds ?? (selectedCompareIds.length ? selectedCompareIds : planIds))
    if (answer) {
      setInput("")
      appendMessages(conversationId, [{ id: `u-${Date.now()}`, role: "user", text }, { id: `a-${Date.now()}`, role: "assistant", ...answer }])
      return
    }
    // Free phrasing the rules missed: ask the locally trained model before the online assistant.
    const guessed = modelAction(text, { products, shownIds: lastShown?.productIds ?? [], selectedIds: selectedCompareIds, cartIds: cartLines.map(line => line.productId), mission })
    if (guessed) { await runAction(conversationId, text, guessed.action, `Understood by Rezalee's own intent model (${Math.round(guessed.confidence * 100)}% sure).`); return }
    busyRef.current = true
    const controller = new AbortController()
    requestController.current = controller
    setInput("")
    setBusy(true)
    setError("")
    setRetryPrompt("")
    const history = activeConversation.messages
      .filter(message => message.text && (message.role === "user" || message.role === "assistant"))
      .slice(-11)
      .map(message => ({ role: message.role, content: message.text ?? "" }))
    // Tell the live model about the running plan so its answers stay consistent with the cards.
    if (mission && planIds.length) history.push({ role: "assistant", content: `Current plan "${mission.goal}": ${planIds.map(id => byId.get(id)?.name).filter(Boolean).join(", ")}.`.slice(0, 500) })
    const shownIds = [...new Set(activeConversation.messages.flatMap(message => [...(message.productIds ?? []), ...(message.comparisonIds ?? [])]))].slice(-24)
    const statedBudgetCents = extractStatedBudgetCents(text)
    const effectiveBudgetCents = statedBudgetCents ?? activeMemory.budgetCents
    const context = {
      ...(effectiveBudgetCents !== undefined ? { budgetCents: effectiveBudgetCents } : {}),
      preferredCategories: activeMemory.preferredCategories,
      preferredBrands: [...new Set([...shopper.likes, ...activeMemory.preferredBrands])],
      ...(initialProductId ? { productId: initialProductId } : {}),
      cart: cartLines.map(line => ({ productId: line.productId, qty: line.qty })),
      viewedIds: activeViewedIds,
      comparedIds: contextOverrides.comparedIds ?? selectedCompareIds,
      rejectedProductIds: activeRejectedIds,
      shownProductIds: shownIds,
      ...(contextOverrides.scenario ? { scenario: contextOverrides.scenario } : liveAgent ? { scenario: "agent" } : {}),
    }
    setAssistant(current => ({
      ...current,
      ...(initialProductId ? { viewedIdsByConversationId: { ...(current.viewedIdsByConversationId ?? { [conversationId]: current.viewedIds ?? [] }), [conversationId]: [initialProductId, ...(current.viewedIdsByConversationId?.[conversationId] ?? current.viewedIds ?? []).filter(id => id !== initialProductId)].slice(0, 20) } } : {}),
      ...(statedBudgetCents ? { memoryByConversationId: { ...(current.memoryByConversationId ?? {}), [conversationId]: { ...(current.memoryByConversationId?.[conversationId] ?? { preferredCategories: [], preferredBrands: [] }), budgetCents: statedBudgetCents } } } : {}),
      conversations: current.conversations.map(conversation => conversation.id !== conversationId ? conversation : {
        ...conversation,
        title: conversation.title === "New shopping conversation" ? text.slice(0, 48) : conversation.title,
        updatedAt: Date.now(),
        messages: [...conversation.messages, { id: `u-${Date.now()}`, role: "user", text }],
      }),
    }))
    try {
      const rawResponse = await sendMessage({ sessionId: `rezalee-${conversationId}`, message: text, history, context }, products, { signal: controller.signal })
      const response = excludeRejectedProducts(rawResponse, activeRejectedIds)
      const next: Msg[] = []
      const priorClarifyingQuestions = activeConversation?.messages.filter(message => Boolean(message.answers?.length)).length ?? 0
      const remainingClarifyingQuestions = Math.max(0, 2 - priorClarifyingQuestions)
      let includedClarifyingQuestions = 0
      for (const block of response.blocks) {
        if (block.type === "clarifying_question") {
          if (includedClarifyingQuestions >= remainingClarifyingQuestions) continue
          includedClarifyingQuestions++
        }
        const id = `a-${Date.now()}-${next.length}`
        if (block.type === "text") next.push({ id, role: "assistant", text: block.text, offlineFallback: response.offlineFallback, toolTrace: response.toolTrace?.map(trace => ({ tool: trace.tool, resultSummary: trace.resultSummary, ok: trace.ok })) })
        if (block.type === "product_cards") next.push({ id, role: "assistant", productIds: block.productIds.slice(0, 3), reasons: block.reasons })
        if (block.type === "comparison_table") next.push({ id, role: "assistant", comparisonIds: block.productIds })
        if (block.type === "no_match") next.push({ id, role: "assistant", text: block.text, productIds: block.alternativeIds, noMatch: true, offlineFallback: response.offlineFallback })
        if (block.type === "clarifying_question") next.push({ id, role: "assistant", text: block.question, answers: block.answers })
        if (block.type === "shopping_project") next.push({ id, role: "assistant", projectTitle: block.title, productIds: block.productIds, budgetCents: block.budgetCents })
        if (block.type === "error") next.push({ id, role: "assistant", text: block.text, errorBlock: true })
      }
      if (response.suggestions?.length && next.length) {
        const latestReply = [...next].reverse().find(message => message.role === "assistant" && (message.text || message.answers?.length))
        const unused = response.suggestions.filter(suggestion => !usedSuggestions.has(suggestion.toLowerCase()))
        if (latestReply && unused.length) latestReply.suggestions = unused.slice(0, 3)
      }
      const reply = [...next].reverse().find(message => message.role === "assistant")
      if (reply && response.actions?.length) reply.proposed = response.actions
      if (liveAgent && response.offlineFallback) next.unshift({ id: `a-${Date.now()}-off`, role: "assistant", offlineFallback: true, text: "The live agent did not answer, so this reply comes from the built-in catalog rules." })
      if (!liveAgent && /\b(set ?up|bundle|home office|video calls?|workspace|travel setup|gaming setup|creator setup)\b/i.test(text)) {
        const priority = /\b(saver|cheapest|lowest price)\b/i.test(text) ? "lowest" : /\b(pro|performance|premium)\b/i.test(text) ? "performance" : "balanced"
        const budgetCents = activeMemory.budgetCents ?? extractStatedBudgetCents(text) ?? Number.MAX_SAFE_INTEGER
        const memoryFilteredProducts = products.filter(product => (!activeMemory.preferredCategories.length || activeMemory.preferredCategories.includes(product.category)) && (!activeMemory.preferredBrands.length || activeMemory.preferredBrands.some(brand => product.brand.toLowerCase().includes(brand.toLowerCase()))))
        const goalProposal = buildGoalBundle(text, budgetCents, memoryFilteredProducts, bundle, priority)
        const latestReply = [...next].reverse().find(message => message.role === "assistant" && !message.errorBlock)
        if (goalProposal && latestReply) latestReply.bundleProposal = goalProposal
      }
      // Without a live model, an open question must not be answered with random products.
      if (response.offlineFallback && !findSlots(normalize(text)).length && /^(what|how|why|who|when|where|can|do|does|is|are|should|will)\b/i.test(text)) {
        next.splice(0, next.length, { id: `a-${Date.now()}`, role: "assistant", offlineFallback: true, text: "I can't answer open questions right now because the live model is not connected. I can still plan a setup, search and compare products, and change your cart.", suggestions: ["Desk setup under $1,500", "Compare 2 phones", "Review my cart"] })
      }
      if (next.length) appendMessages(conversationId, next)
    } catch {
      // Navigating away or pressing Stop is an intentional cancellation, not a user-facing failure.
      if (!controller.signal.aborted && mountedRef.current) {
        setError("The assistant request could not be completed. Retry in a moment.")
        setRetryPrompt(text)
      }
    } finally {
      if (requestController.current === controller) requestController.current = null
      busyRef.current = false
      if (mountedRef.current) setBusy(false)
    }
  }, [mission, shopper, ownedIds, byId, input, activeConversation, activeMemory, initialProductId, cartLines, activeViewedIds, activeRejectedIds, selectedCompareIds, setAssistant, products, appendMessages, usedSuggestions, runAction, liveAgent])

  const stop = () => requestController.current?.abort()

  const handledInitialMessage = useRef("")
  useEffect(() => {
    if (!assistantHydrated) return
    const text = initialMessage.trim()
    if (!text) {
      handledInitialMessage.current = ""
      return
    }
    if (handledInitialMessage.current === text) return
    handledInitialMessage.current = text
    onInitialMessageHandled?.()
    void send(text, initialContext)
  }, [initialMessage, initialContext, assistantHydrated, send, onInitialMessageHandled])

  const newChat = () => {
    setUsedSuggestions(new Set())
    const id = `conversation-${Date.now()}`
    setAssistant(current => ({ ...current, activeId: id, conversations: [makeConversation(id), ...current.conversations].slice(0, 30), projectIdsByConversationId: { ...(current.projectIdsByConversationId ?? { [current.activeId]: current.projectIds }), [id]: [] }, viewedIdsByConversationId: { ...(current.viewedIdsByConversationId ?? { [current.activeId]: current.viewedIds ?? [] }), [id]: [] }, rejectedProductIdsByConversationId: { ...(current.rejectedProductIdsByConversationId ?? {}), [id]: [] } }))
    setInput("")
    setError("")
    setRetryPrompt("")
    setHistoryOpen(false)
    setContextOpen(false)
  }

  const shareCompare = async () => {
    if (selectedCompareIds.length < 2) return
    const copied = await onShareCompare()
    setCompareNotice(copied ? "Shareable comparison link copied." : "Could not copy the comparison link. Check browser clipboard permissions.")
  }

  const handleCompare = (id: string) => {
    const product = byId.get(id)
    if (!product) return
    if (selectedCompareIds.includes(id)) {
      onCompare(id)
      setCompareNotice("")
      return
    }
    if (selectedCompareIds.length >= 4) {
      setCompareNotice("You can compare up to four products at a time.")
      return
    }
    if (selectedCompareIds.length && byId.get(selectedCompareIds[0])?.kind !== product.kind) {
      setCompareNotice("Choose products of the same type. Clear your current comparison first.")
      return
    }
    onCompare(id)
    setCompareNotice("")
  }

  const handleView = (id: string) => {
    if (!activeConversation) return
    setAssistant(current => {
      const currentIds = current.viewedIdsByConversationId?.[activeConversation.id] ?? (current.viewedIdsByConversationId ? [] : current.viewedIds ?? [])
      return { ...current, viewedIdsByConversationId: { ...(current.viewedIdsByConversationId ?? { [activeConversation.id]: current.viewedIds ?? [] }), [activeConversation.id]: [id, ...currentIds.filter(item => item !== id)].slice(0, 20) } }
    })
    setDetailProductId(id)
  }

  const updateMemory = (patch: Partial<AssistantMemory>) => {
    if (!activeConversation) return
    setAssistant(current => ({
      ...current,
      memoryByConversationId: {
        ...(current.memoryByConversationId ?? {}),
        [activeConversation.id]: { ...(current.memoryByConversationId?.[activeConversation.id] ?? { preferredCategories: [], preferredBrands: [] }), ...patch },
      },
    }))
  }

  const renameConversation = (id: string) => {
    const title = renameDraft.trim().slice(0, 60)
    if (title) updateConversation(id, conversation => ({ ...conversation, title, updatedAt: Date.now() }))
    setRenamingId("")
    setRenameDraft("")
  }

  const deleteConversation = (id: string) => {
    setAssistant(current => {
      const conversations = current.conversations.filter(conversation => conversation.id !== id)
      const next = conversations.length ? conversations : [makeConversation(INITIAL_ASSISTANT_STATE.activeId)]
      const activeId = current.activeId === id ? next[0].id : current.activeId
      const memoryByConversationId = { ...(current.memoryByConversationId ?? {}) }
      delete memoryByConversationId[id]
      return { ...current, conversations: next, activeId, memoryByConversationId }
    })
  }

  const clearContext = () => {
    if (!activeConversation) return
    selectedCompareIds.forEach(onCompare)
    setAssistant(current => {
      const memoryByConversationId = { ...(current.memoryByConversationId ?? {}) }
      delete memoryByConversationId[activeConversation.id]
      const viewedIdsByConversationId = { ...(current.viewedIdsByConversationId ?? {}) }
      viewedIdsByConversationId[activeConversation.id] = []
      const rejectedProductIdsByConversationId = { ...(current.rejectedProductIdsByConversationId ?? {}), [activeConversation.id]: [] }
      return { ...current, memoryByConversationId, viewedIdsByConversationId, rejectedProductIdsByConversationId, viewedIds: [] }
    })
  }

  const rejectProduct = (id: string) => {
    if (!activeConversation) return
    setAssistant(current => {
      const rejected = current.rejectedProductIdsByConversationId?.[activeConversation.id] ?? []
      if (rejected.includes(id)) return current
      return {
        ...current,
        rejectedProductIdsByConversationId: { ...(current.rejectedProductIdsByConversationId ?? {}), [activeConversation.id]: [...rejected, id] },
      }
    })
  }

  const allowProductAgain = (id: string) => {
    if (!activeConversation) return
    setAssistant(current => ({
      ...current,
      rejectedProductIdsByConversationId: { ...(current.rejectedProductIdsByConversationId ?? {}), [activeConversation.id]: (current.rejectedProductIdsByConversationId?.[activeConversation.id] ?? []).filter(item => item !== id) },
    }))
  }

  const addProject = (id: string) => {
    if (!activeConversation) return
    setAssistant(current => {
      const currentIds = current.projectIdsByConversationId?.[activeConversation.id] ?? (current.projectIdsByConversationId ? [] : current.projectIds)
      const nextIds = currentIds.includes(id) ? currentIds.filter(item => item !== id) : [...currentIds, id]
      return { ...current, projectIdsByConversationId: { ...(current.projectIdsByConversationId ?? { [activeConversation.id]: current.projectIds }), [activeConversation.id]: nextIds } }
    })
  }

  const addAllToCart = () => {
    projectItems.forEach(product => {
      if (product.isSynthetic || product.stock > 0) {
        onAddToCart(product.id)
      }
    })
  }

  const editLastUserMessage = (messageId: string, text: string) => {
    if (!activeConversation || busy) return
    setInput(text)
    updateConversation(activeConversation.id, conversation => {
      const index = conversation.messages.findIndex(message => message.id === messageId)
      return { ...conversation, messages: index < 0 ? conversation.messages : conversation.messages.slice(0, index), updatedAt: Date.now() }
    })
  }

  const matchingConversations = assistant.conversations.filter(conversation => {
    const query = historyQuery.trim().toLowerCase()
    return !query || conversation.title.toLowerCase().includes(query) || conversation.messages.some(message => message.text?.toLowerCase().includes(query))
  })

  const runPaletteCommand = () => {
    const command = paletteQuery.trim().toLowerCase()
    if (!command) return
    if (/^(show|open) (my )?(cart|bag)$/.test(command)) { setPaletteOpen(false); onOpenCart(); return }
    if (/^(toggle|switch) (the )?theme$/.test(command)) { setPaletteOpen(false); onSetTheme(themeMode === "dark" ? "light" : "dark"); return }
    if (/^(compare|compare these|compare selected)$/.test(command)) {
      const candidates = paletteMatches.length >= 2 ? paletteMatches.slice(0, 4) : products.filter(product => selectedCompareIds.includes(product.id))
      if (candidates.length < 2) { setError("Choose at least two catalog products before running a comparison."); return }
      candidates.forEach(product => { if (!selectedCompareIds.includes(product.id)) onCompare(product.id) })
      setPaletteOpen(false); setCompareOpen(true); return
    }
    setPaletteOpen(false)
    void send(paletteQuery)
  }

  return (
    <div data-theme={darkTheme ? "dark" : "light"} className="min-h-screen bg-[var(--rz-bg)] text-[var(--rz-text)]">
      <header className="sticky top-0 z-30 border-b border-[var(--rz-border)] bg-[var(--rz-surface)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3 px-4 py-3 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button onClick={onShop} aria-label="Return to Rezalee storefront" className="shrink-0"><Wordmark /></button>
            <span className="hidden rounded-full bg-[var(--rz-orange-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--rz-orange)] sm:inline-flex">AI Mode</span>
            <span role="status" aria-live="polite" className="inline-flex rounded-full border border-[var(--rz-border)] px-2 py-1.5 text-[10px] sm:px-3 sm:text-xs">{aiServiceStatus === "checking" ? "AI checking" : aiServiceStatus === "online" ? "AI online" : aiServiceStatus === "not_configured" ? "Built-in mode" : "Built-in mode"}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button onClick={() => setHistoryOpen(value => !value)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs lg:hidden" aria-expanded={historyOpen}>History</button>
            <button onClick={() => setContextOpen(value => !value)} aria-expanded={contextOpen} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Memory & Context</button><button type="button" onClick={() => onSetTheme(themeMode === "dark" ? "light" : "dark")} aria-label={themeMode === "dark" ? "Switch to light theme" : "Switch to dark theme"} title={themeMode === "dark" ? "Light theme" : "Dark theme"} className="grid min-h-10 min-w-10 place-items-center rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] text-lg">{themeMode === "dark" ? "☀" : "☾"}</button>
            <button onClick={() => setCompareOpen(true)} disabled={selectedCompareIds.length < 2} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Compare {selectedCompareIds.length}</button>
            <button type="button" onClick={onOpenCart} className="relative grid h-10 w-10 place-items-center rounded-full border border-[var(--rz-border)] text-sm" aria-label={`Open cart, ${cartCount} items`}>🛒{cartCount > 0 && <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-[var(--rz-orange)] text-xs text-[var(--rz-bg)]">{cartCount}</span>}</button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1500px] lg:min-h-[calc(100vh-65px)] lg:grid-cols-[250px_minmax(0,1fr)]">
        {historyOpen && <button aria-label="Close conversation history" className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setHistoryOpen(false)} />}
        <aside className={`${historyOpen ? "fixed inset-y-0 left-0 z-40 block w-[min(90vw,320px)] overflow-y-auto pt-20 shadow-2xl" : "hidden"} border-r border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 lg:static lg:z-auto lg:block lg:w-auto lg:overflow-visible lg:border-b-0 lg:p-5 lg:pt-5 lg:shadow-none`}>
          <div className="mb-3 flex items-center justify-between lg:hidden"><span className="text-sm font-semibold">Conversations</span><button onClick={() => setHistoryOpen(false)} aria-label="Close conversation history" className="min-h-9 min-w-9 rounded-lg border border-[var(--rz-border)]">×</button></div>
          <button onClick={newChat} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--rz-green)] px-4 text-sm font-semibold text-[var(--rz-bg)]"><Icon name="plus" size={17} />New chat</button>
          <div className="mt-6 flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-[.15em] text-[var(--rz-muted)]">Recent conversations</p><span className="text-xs text-[var(--rz-muted)]">{matchingConversations.length}</span></div><input aria-label="Search conversation history" value={historyQuery} onChange={event => setHistoryQuery(event.target.value)} placeholder="Search conversations" className="mt-3 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-xs" />
          <nav aria-label="Conversation history" className="mt-3 space-y-2">
            {matchingConversations.map(conversation => <div key={conversation.id} className={`rounded-lg px-2 py-2 ${conversation.id === activeConversation?.id ? "bg-[var(--rz-bg)] ring-1 ring-[var(--rz-border)]" : ""}`}>
              {renamingId === conversation.id ? <div className="space-y-2"><input aria-label="Conversation title" value={renameDraft} onChange={event => setRenameDraft(event.target.value)} className="min-h-9 w-full rounded-md border border-[var(--rz-border)] bg-[var(--rz-surface)] px-2 text-xs" /><div className="flex gap-2"><button onClick={() => renameConversation(conversation.id)} className="text-xs underline">Save</button><button onClick={() => setRenamingId("")} className="text-xs underline">Cancel</button></div></div> : <button onClick={() => { setAssistant(current => ({ ...current, activeId: conversation.id })); setHistoryOpen(false); setError("") }} aria-current={conversation.id === activeConversation?.id ? "page" : undefined} className="min-h-9 w-full text-left text-sm"><span className="block truncate">{conversation.title}</span><span className="mt-1 block text-xs font-normal opacity-70">{conversation.messages.filter(message => message.role === "user").length} messages</span></button>}
              <div className="mt-1 flex gap-3 pl-1"><button onClick={() => { setRenamingId(conversation.id); setRenameDraft(conversation.title) }} className="min-h-7 text-[11px] underline">Rename</button><button onClick={() => deleteConversation(conversation.id)} className="min-h-7 text-[11px] text-[var(--rz-danger)] underline">Delete</button></div>
            </div>)}
          </nav>
          <div className="mt-7 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"><p className="text-xs font-semibold text-[var(--rz-text)]">Your shopping project</p><p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">Saved products stay here across navigation and reloads.</p><p className="mt-2 text-xs text-[var(--rz-muted)]">{projectItems.length} saved products</p></div>
        </aside>

        <main className="min-w-0 px-4 pb-36 pt-7 sm:px-6 lg:px-10 lg:pt-10">
          <section className="mx-auto max-w-4xl">
            <div className="mb-8 text-center">
              <p className="mb-3 inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[.2em] rz-ai-accent">Rezalee · AI shopping workspace</p>
              <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-5xl">What are you trying to make happen?</h1>
              <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-[var(--rz-muted)]">Describe the outcome, not just the product. Discover options, compare trade-offs, and build a setup from one connected catalog.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <PromptChips disabled={busy} onPick={send} />
              </div>
            </div>

            <div aria-live="polite" className="space-y-5">
              {messages.map(message => (
                <article key={message.id} className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                  {message.role === "assistant" && <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--rz-green)] text-sm font-bold text-[var(--rz-bg)]">R</div>}
                  <div className={`min-w-0 max-w-[min(100%,48rem)] ${message.missionCard ? "w-full" : ""} rounded-2xl p-4 sm:p-5 ${message.role === "user" ? "bg-[var(--rz-green)] text-[var(--rz-bg)]" : "border border-[var(--rz-border)] bg-[var(--rz-surface)]"}`}>
                    {message.role === "user" && <><p className="mb-1 text-xs opacity-70">You</p>{activeConversation?.messages.at(-1)?.id === message.id && <button type="button" onClick={() => editLastUserMessage(message.id, message.text ?? "")} className="mb-2 min-h-8 rounded-md border border-white/30 px-2 text-[11px] underline">Edit message</button>}</>}
                    {message.text && <p className={`whitespace-pre-line text-sm leading-6 ${message.errorBlock ? "text-[var(--rz-danger)]" : ""}`}>{message.text}</p>}{message.role === "assistant" && message.text && !message.errorBlock && <CopyButton label="Copy answer" text={() => message.text ?? ""} className="mt-1 min-h-8 text-[11px] text-[var(--rz-muted)] underline" />}
                    {message.missionCard && mission && message.id === messages.filter(m => m.missionCard).at(-1)?.id && <div className="mt-3"><MissionBoard onOwn={onOwn} taste={shopper} offers={offers} mission={mission} products={products} onChange={onMission} onAdd={onAddItems} onView={handleView} busy={cartPending} /></div>}{message.missionCard && message.id !== messages.filter(m => m.missionCard).at(-1)?.id && <p className="mt-2 text-xs text-[var(--rz-muted)]">The current plan is shown further down.</p>}{message.bundleProposal && <section className="mt-4 rounded-xl border border-[var(--rz-orange)]/40 rz-ai-soft p-4"><FlowSteps at="bundle" /><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--rz-orange)]">Goal-based setup</p><h3 className="mt-1 text-sm font-semibold">{message.bundleProposal.name}</h3></div><span className="rounded-full bg-[var(--rz-surface)] px-2 py-1 text-[10px]">{message.bundleProposal.items.length} products</span></div><div className="mt-3 space-y-2">{message.bundleProposal.items.map(line => { const product = byId.get(line.productId); return product ? <div key={line.productId} className="flex items-center gap-2 text-xs"><Photo src={product.imageUrl} alt={product.name} fallbackSrc={productFallback(product.category)} className="h-9 w-9 rounded-md"/><span className="min-w-0 flex-1">{product.name} × {line.qty}</span><strong>{money(product.priceCents * line.qty)}</strong></div> : null })}</div><p className="mt-3 text-[10px] leading-5 text-[var(--rz-muted)]">{message.bundleProposal.explanation} Listed catalog total only; the server must refresh the quote before adding.</p><button disabled={cartPending} onClick={() => void onAddBundle(message.bundleProposal!)} className="mt-3 min-h-10 rounded-lg bg-[var(--rz-orange-action)] px-4 text-xs font-semibold text-[var(--rz-bg)]">Quote and add setup →</button></section>}
                    {message.projectTitle && <div className="mb-2 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"><p className="text-xs font-semibold uppercase tracking-wide text-[var(--rz-orange)]">Shopping project</p><p className="mt-1 font-semibold">{message.projectTitle}</p>{message.budgetCents !== undefined && <p className="mt-1 text-xs text-[var(--rz-muted)]">Target budget: {money(message.budgetCents)}</p>}</div>}
                    {message.productIds && message.productIds.length > 0 && <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{message.productIds.filter(id => !activeRejectedIds.includes(id)).map(id => {
                      const product = byId.get(id)
                      if (!product) return null
                      return <div key={id} className="overflow-hidden rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)]">
                        <button onClick={() => handleView(id)} className="block w-full text-left"><Photo src={product.imageUrl} alt={product.name} fallbackSrc={productFallback(product.category)} className="aspect-[4/3] w-full" /><div className="p-3"><p className="text-xs text-[var(--rz-muted)]">{product.category} · {product.brand}</p><p className="mt-1 font-medium leading-snug">{product.name}</p><p className="mt-1 text-sm font-semibold"><SalePrice id={product.id} priceCents={product.priceCents} format={money} /></p><Stars productId={id} /><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.stock > 0 ? `${product.stock} in ${product.isSynthetic ? "demo " : ""}stock` : "Currently out of stock"}</p>{activeMemory.budgetCents !== undefined && product.priceCents > activeMemory.budgetCents && <p className="mt-2 inline-flex rounded-full bg-[var(--rz-warning-soft)] px-2 py-1 text-[10px] font-semibold text-[var(--rz-warning)]">Over your stated budget</p>}{message.reasons?.[id] && <p className="mt-2 line-clamp-2 text-xs text-[var(--rz-muted)]">{message.reasons[id]}</p>}</div></button>
                        <div className="flex flex-wrap gap-2 border-t border-[var(--rz-border)] p-2"><AddToCart name={product.name} stock={product.stock} inCart={cartLines.find(line => line.productId === id)?.qty ?? 0} pending={pendingIds.includes(id)} onAdd={qty => onAddToCart(id, false, qty)} /><button onClick={() => handleCompare(id)} aria-pressed={selectedCompareIds.includes(id)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">{selectedCompareIds.includes(id) ? "✓ Compared" : "Compare"}</button><button onClick={() => handleView(id)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Details</button><button onClick={() => addProject(id)} aria-pressed={activeProjectIds.includes(id)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs" aria-label="Save to plan">{activeProjectIds.includes(id) ? "✓ In plan" : "+ Save to plan"}</button><select aria-label={`Not interested in ${product.name}`} value="" onChange={event => { const reason = event.target.value; rejectProduct(id); if (activeProjectIds.includes(id)) addProject(id); setHiddenNotice(id); void sendPost({ action: "post", type: "signal", productId: id, author: "Customer", body: reason }).catch(() => undefined) }} className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2 text-[11px]"><option value="" disabled>Not interested…</option>{["Already own it", "Too expensive", "Wrong type", "Other brand"].map(r => <option key={r}>{r}</option>)}</select></div>
                      </div>
                    })}</div>}
                    {message.proposed?.map((p, i) => <button key={i} type="button" className="mt-3 mr-2 min-h-10 rounded-lg bg-[var(--rz-orange)] px-4 text-sm font-semibold text-[var(--rz-bg)] disabled:opacity-50" onClick={event => { const button = event.currentTarget; if (p.type === "add_to_cart") { button.disabled = true; void Promise.resolve(onAddItems(p.productIds.map(productId => ({ productId, qty: 1 })))).then(ok => { button.disabled = ok }) } else p.productIds.filter(id => !selectedCompareIds.includes(id)).forEach(onCompare) }}>{p.type === "add_to_cart" ? "Add to bag" : "Compare"}: {p.productIds.map(id => byId.get(id)?.name ?? id).join(", ")}</button>)}
                    {message.comparisonIds && message.comparisonIds.length > 1 && <CompareCard items={message.comparisonIds.map(id => byId.get(id)).filter((product): product is MerchantProduct => Boolean(product))} cartLines={cartLines} pendingIds={pendingIds} onAdd={(id, qty) => void onAddToCart(id, false, qty)} />}
                    {message.cartReview && <CartReviewCard lines={cartLines} products={products} onAdd={id => void onAddToCart(id, false)} pendingIds={pendingIds} />}
                    {(message.answers?.length || message.suggestions?.length) && message.id === messages.at(-1)?.id && messages.at(-1)?.role === "assistant" && <div className="mt-3 flex flex-wrap gap-2">{[...new Set([...(message.answers ?? []), ...(message.suggestions ?? [])])].filter(answer => !usedSuggestions.has(answer.toLowerCase())).map(answer => <button key={answer} onClick={() => { setUsedSuggestions(previous => new Set(previous).add(answer.toLowerCase())); void send(answer) }} disabled={busy} className="min-h-9 rounded-full border border-[var(--rz-orange)]/40 px-3 py-1.5 text-xs text-[var(--rz-orange)] disabled:opacity-50">{answer}</button>)}</div>}{message.offlineFallback && <p className="mt-3 inline-flex rounded-full bg-[var(--rz-bg)] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--rz-muted)]">AI unavailable · offline suggestions</p>}{message.toolTrace && message.toolTrace.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{message.toolTrace.map((trace, index) => <span key={`${trace.tool}-${index}`} className="rounded-full border border-[var(--rz-border)] px-2 py-1 text-[10px] text-[var(--rz-muted)]">{trace.ok ? "✓" : "!"} {trace.tool.replaceAll("_", " ")}</span>)}</div>}
                  </div>
                  {message.role === "user" && <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--rz-orange)] text-xs font-bold text-[var(--rz-bg)]">You</div>}
                </article>
              ))}
              {busy && <div className="flex gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--rz-green)] text-sm font-bold text-[var(--rz-bg)]">R</div><div className="flex items-center gap-2 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 py-3"><span className="h-2 w-2 animate-pulse rounded-full bg-[var(--rz-orange)]"/><span className="text-xs text-[var(--rz-muted)]">Checking catalog and preparing an answer…</span><button onClick={stop} className="ml-2 min-h-8 rounded-md border border-[var(--rz-border)] px-2 text-xs">Stop</button></div></div>}
              {compareNotice && <p role="status" className="rounded-lg border border-[var(--rz-border)] px-3 py-2 text-xs text-[var(--rz-muted)]">{compareNotice}</p>}
              {error && <div role="alert" className="rounded-xl border border-red-300 bg-[var(--rz-danger-soft)] p-4 text-sm text-[var(--rz-danger)]"><p>{error}</p><button onClick={() => send(retryPrompt)} className="mt-2 min-h-9 rounded-lg border border-red-300 px-3 text-xs font-semibold">Retry request</button></div>}
              <div ref={bottomRef} />
            </div>

            {messages.length <= 1 && <section className="mt-8"><p className="mb-3 text-center text-xs font-semibold uppercase tracking-[.16em] text-[var(--rz-muted)]">Try a starting point</p><div className="grid gap-2 sm:grid-cols-2">{PROMPTS.map(prompt => <button key={prompt} onMouseEnter={() => setPreview(prompt)} onMouseLeave={() => setPreview("")} onFocus={() => setPreview(prompt)} onBlur={() => setPreview("")} onClick={() => send(prompt)} disabled={busy} className="min-h-12 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 py-3 text-left text-sm transition hover:border-[var(--rz-orange)] disabled:opacity-50">{prompt} <span className="float-right text-[var(--rz-orange)]">↗</span></button>)}</div></section>}
          </section>

          {projectItems.length > 0 && <section className="mx-auto mt-10 max-w-4xl rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-muted)]">Saved shopping project</p><p className="mt-1 text-sm">{projectItems.length} products · {money(projectTotal)} · current catalog prices</p></div><button onClick={addAllToCart} disabled={cartPending} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs font-semibold">Add individually</button><button onClick={() => void onAddBundle({ items: projectItems.filter(product => product.isSynthetic || product.stock > 0).map(product => ({ productId: product.id, qty: 1 })), discountPct: 0, explanation: "Customer-curated setup. Server quote and stock/policy checks are applied before adding to cart." })} disabled={cartPending || projectItems.filter(product => product.isSynthetic || product.stock > 0).length < 2} className="min-h-10 rounded-lg bg-[var(--rz-orange-action)] px-3 text-xs font-semibold text-[var(--rz-bg)]">Quote setup</button></div><div className="mt-4 grid gap-3 sm:grid-cols-2">{projectItems.map(product => <div key={product.id} className="flex items-center gap-3 border-t border-[var(--rz-border)] pt-3"><Photo src={product.imageUrl} alt={product.name} fallbackSrc={productFallback(product.category)} className="h-14 w-14 rounded-lg"/><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{product.name}</p><p className="text-xs text-[var(--rz-muted)]">{money(product.priceCents)}</p></div><button onClick={() => addProject(product.id)} className="min-h-9 px-2 text-xs underline">Remove</button></div>)}</div></section>}
        </main>
      </div>

      {contextOpen && <>
        <button aria-label="Close memory and context panel" className="fixed inset-0 z-30 bg-black/30 lg:bg-transparent" onClick={() => setContextOpen(false)} />
        <aside aria-label="Memory and context" className="fixed inset-y-0 right-0 z-40 w-[min(92vw,360px)] overflow-y-auto border-l border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 pt-20 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-orange)]">This conversation</p><h2 className="mt-1 text-xl font-semibold">Memory & Context</h2></div><button onClick={() => setContextOpen(false)} aria-label="Close context panel" className="min-h-10 min-w-10 rounded-lg border border-[var(--rz-border)]">×</button></div>
          <p className="mt-2 text-xs leading-5 text-[var(--rz-muted)]">Only preferences you enter and actions you take are used. Product prices and stock are re-read from the catalog on the server.</p>
          <div className="mt-6 space-y-4"><label className="flex items-center justify-between gap-3 text-xs font-semibold">Use memory in this assistant<input type="checkbox" checked={memoryEnabled} onChange={event => setMemoryEnabled(event.target.checked)} /></label>{!memoryEnabled && <p className="rounded-lg bg-[var(--rz-warning-soft)] p-3 text-xs text-[var(--rz-warning)]">Memory is off. Saved preferences are not included in recommendations until you turn it on again.</p>}
            <label className="block text-xs font-semibold">Stated budget (USD)<input type="number" min="1" max="1000000" disabled={!memoryEnabled} value={activeMemory.budgetCents === undefined ? "" : (activeMemory.budgetCents / 100).toString()} onChange={event => { const value = Number(event.target.value); updateMemory({ budgetCents: Number.isSafeInteger(Math.round(value * 100)) && value > 0 ? Math.round(value * 100) : undefined }) }} placeholder="Not set" className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm font-normal" /></label>
            <label className="block text-xs font-semibold">Preferred categories<input disabled={!memoryEnabled} value={activeMemory.preferredCategories.join(", ")} onChange={event => updateMemory({ preferredCategories: event.target.value.split(",").map(item => item.trim()).filter(Boolean).slice(0, 10) })} placeholder="Audio, Computing" className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm font-normal" /></label>
            <label className="block text-xs font-semibold">Preferred brands<input disabled={!memoryEnabled} value={activeMemory.preferredBrands.join(", ")} onChange={event => updateMemory({ preferredBrands: event.target.value.split(",").map(item => item.trim()).filter(Boolean).slice(0, 10) })} placeholder="Brand names you stated" className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm font-normal" /></label>
            <button onClick={clearContext} className="min-h-10 w-full rounded-lg border border-red-300 px-3 text-xs font-semibold text-[var(--rz-danger)]">Clear saved preferences & viewed history</button>
          </div>
          <section className="mt-7 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Remembered about you</h3>
            {[
              ...shopper.likes.map(v => ({ key: `like-${v}`, label: `Prefers ${v}`, patch: { forgetBrands: [v] } })),
              ...shopper.avoids.map(v => ({ key: `avoid-${v}`, label: `Avoids ${v}`, patch: { forgetBrands: [v] } })),
              ...shopper.owned.map(v => ({ key: `own-${v}`, label: `Owns ${v}`, patch: { disown: [v] } })),
              ...shopper.watches.map(w => ({ key: `watch-${w.productId}`, label: `Watching ${byId.get(w.productId)?.name ?? w.productId}`, patch: { unwatch: [w.productId] } })),
            ].map(row => <div key={row.key} className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="truncate">{row.label}</span><button onClick={() => onRemember(row.patch)} className="min-h-8 px-2 underline">Forget</button></div>)}
            {!(shopper.likes.length + shopper.avoids.length + shopper.owned.length + shopper.watches.length) && <p className="mt-2 text-xs text-[var(--rz-muted)]">Nothing yet. Try “I prefer Sony” or “I already have a laptop”.</p>}
          </section>
          <section className="mt-7 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Liked / saved products</h3>{projectItems.length ? projectItems.map(product=><div key={product.id} className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="truncate">{product.name}</span><button onClick={()=>addProject(product.id)} className="min-h-8 px-2 underline">Remove</button></div>) : <p className="mt-2 text-xs text-[var(--rz-muted)]">Use “Add to my setup” on any recommendation to save it here.</p>}</section>
          <section className="mt-7 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Cart context</h3>{cartItems.length ? cartItems.map(line => <p key={line.productId} className="mt-2 text-xs text-[var(--rz-muted)]">{line.product.name} × {line.qty}</p>) : <p className="mt-2 text-xs text-[var(--rz-muted)]">Your cart is empty.</p>}<p className="mt-3 text-xs text-[var(--rz-muted)]">Current cart value: {money(cartTotalCents)}. {activeMemory.budgetCents !== undefined ? (cartTotalCents <= activeMemory.budgetCents ? "Within your stated budget." : "Over your stated budget.") : "Set a budget above to compare this total."}</p></section>
          <section className="mt-6 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Not interested</h3>{activeRejectedIds.length ? activeRejectedIds.map(id => { const product = byId.get(id); return <div key={id} className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="truncate">{product?.name ?? id}</span><button onClick={() => allowProductAgain(id)} className="min-h-8 px-2 underline">Allow again</button></div> }) : <p className="mt-2 text-xs text-[var(--rz-muted)]">No products excluded from this conversation.</p>}</section>
    <section className="mt-6 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Recently viewed</h3>{viewedItems.length ? viewedItems.slice(0, 8).map(product => <div key={product.id} className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="truncate">{product.name}</span><button onClick={() => setAssistant(current => ({ ...current, viewedIdsByConversationId: { ...(current.viewedIdsByConversationId ?? {}), [activeConversation.id]: (current.viewedIdsByConversationId?.[activeConversation.id] ?? activeViewedIds).filter(id => id !== product.id) } }))} className="min-h-8 px-2 underline">Remove</button></div>) : <p className="mt-2 text-xs text-[var(--rz-muted)]">No viewed products recorded yet.</p>}</section>
          <section className="mt-6 border-t border-[var(--rz-border)] pt-5"><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Compared products</h3><button onClick={() => void shareCompare()} disabled={selectedCompareIds.length < 2} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-2 text-xs disabled:opacity-40">Copy share link</button></div>{selectedCompareIds.length ? selectedCompareIds.map(id => <div key={id} className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="truncate text-[var(--rz-muted)]">{byId.get(id)?.name ?? id}</span><button onClick={() => onCompare(id)} className="min-h-8 px-2 underline">Remove</button></div>) : <p className="mt-2 text-xs text-[var(--rz-muted)]">No products selected for comparison.</p>}</section>
          {initialProductId && <p className="mt-5 rounded-lg bg-[var(--rz-bg)] p-3 text-xs">Product in focus: {byId.get(initialProductId)?.name ?? initialProductId}</p>}
        </aside>
      </>}

      {paletteOpen && <Modal title="Quick actions" onClose={() => setPaletteOpen(false)}><p className="mb-3 text-xs text-[var(--rz-muted)]">Search the catalog or run an action. Shortcut: Ctrl/Cmd + K.</p><div className="flex gap-2"><input autoFocus value={paletteQuery} onChange={event => setPaletteQuery(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();runPaletteCommand()}}} placeholder="Search products or type an action…" className="min-h-12 min-w-0 flex-1 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"/><button onClick={runPaletteCommand} disabled={!paletteQuery.trim()} className="min-h-12 rounded-xl bg-[var(--rz-orange-action)] px-4 text-xs font-semibold text-[var(--rz-bg)] disabled:opacity-40">Run</button></div><p className="mt-2 text-[10px] text-[var(--rz-muted)]">Try: “headphones under 100”, “compare these”, “show my cart”, or “toggle theme”.</p><div className="mt-4 grid gap-2 sm:grid-cols-2"><button onClick={() => { setPaletteOpen(false); onOpenCart() }} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-left text-sm">Show my cart</button><button onClick={() => { setPaletteOpen(false); setCompareOpen(true) }} disabled={selectedCompareIds.length < 2} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-left text-sm disabled:opacity-40">Compare selected products</button><button onClick={() => { setPaletteOpen(false); onSetTheme(themeMode === "dark" ? "light" : "dark") }} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-left text-sm">Toggle theme</button><button onClick={() => { setPaletteOpen(false); void send(paletteQuery || "Help me choose the right product for my needs.") }} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-left text-sm">Ask AI</button></div><div className="mt-4 space-y-1">{paletteMatches.map(product => <button key={product.id} onClick={() => { setPaletteOpen(false); setDetailProductId(product.id) }} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-xs hover:bg-[var(--rz-soft)]"><Photo src={product.imageUrl} alt="" fallbackSrc={productFallback(product.category)} className="h-8 w-8 rounded-md"/>{product.name}<span className="ml-auto text-[var(--rz-muted)]">{money(product.priceCents)}</span></button>)}</div></Modal>}
      {hiddenNotice && <div role="status" className="fixed bottom-24 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 py-3 text-sm shadow-xl"><span>Removed. It will not be suggested again in this chat.</span><button className="font-semibold text-[var(--rz-orange)] underline" onClick={() => { allowProductAgain(hiddenNotice); setHiddenNotice("") }}>Undo</button><button aria-label="Dismiss" onClick={() => setHiddenNotice("")}>×</button></div>}
      {detailProductId && byId.get(detailProductId) && <ProductDetail product={byId.get(detailProductId)!} products={products} onClose={() => setDetailProductId("")} onAddToCart={id => { onAddToCart(id); setDetailProductId("") }} onOpen={product => setDetailProductId(product.id)} cartPending={cartPending} onAskAI={(product, question) => { setDetailProductId(""); setInput(question || `Help me evaluate ${product.name} and explain its trade-offs.`) }} />}
      {compareOpen && <CompareView products={selectedCompareIds.map(id => byId.get(id)).filter((product): product is MerchantProduct => Boolean(product))} onClose={() => setCompareOpen(false)} onAddToCart={id => onAddToCart(id, false)} cartCount={cartCount} onAskAI={() => { setCompareOpen(false); void send("Compare these selected products and explain the key differences and trade-offs.", { comparedIds: selectedCompareIds, scenario: "comparison" }) }} cartPending={cartPending} />}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--rz-border)] bg-[var(--rz-surface)]/95 px-3 pb-2 pt-3 backdrop-blur sm:px-5">
        <form onSubmit={event => { event.preventDefault(); void send() }} className="mx-auto flex max-w-4xl items-center gap-2 rounded-2xl border border-[var(--rz-border)] rz-ai-soft p-2 shadow-lg shadow-black/5">
          <input value={input} onChange={event => setInput(event.target.value)} placeholder={preview || "Describe your goal, budget, or product…"} className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none" disabled={busy}/>
          <button type="submit" disabled={busy || !input.trim()} className="min-h-10 rounded-xl bg-[var(--rz-orange)] px-4 text-sm font-semibold text-[var(--rz-bg)] disabled:opacity-40">Send</button>{busy && <button type="button" onClick={stop} className="min-h-10 rounded-xl border border-[var(--rz-border)] px-3 text-xs">Stop</button>}
        </form>
        <p className="pt-2 text-center text-xs text-[var(--rz-muted)]">Product suggestions use the available catalog. Checkout does not collect payment.</p>
      </div>
    </div>
  )
}
