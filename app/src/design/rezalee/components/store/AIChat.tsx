"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { ChatResponse, MerchantProduct } from "../../types"
import { extractStatedBudgetCents, sendMessage } from "../../data/chatAdapter"
import { trackEvent } from "../../data/events"
import { money } from "../../data/api"
import { usePersistedState } from "../../hooks/usePersistedState"
import { isAssistantState, type AssistantMessage, type AssistantMemory, type AssistantState } from "../../data/persistence"
import { Photo, Wordmark } from "../shared/UI"
import Icon from "../shared/Icon"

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
  "Find headphones for commuting",
  "Compare phones under $700",
  "Build a portable work setup",
  "Find a camera for travel",
  "Build a creator starter bundle",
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

export default function AIChat({
  products,
  cartCount,
  cartPending,
  cartLines,
  initialProductId = "",
  onAddToCart,
  onAddBundle,
  onCompare,
  onOpenCompare,
  onShareCompare,
  selectedCompareIds,
  onView,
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
  cartLines: Array<{ productId: string; qty: number; unitPriceCents: number }>
  initialProductId?: string
  onAddToCart: (id: string) => void
  onAddBundle: (proposal: { items: Array<{ productId: string; qty: number }>; discountPct: number; explanation: string }) => Promise<boolean> | boolean
  onCompare: (id: string) => void
  onOpenCompare: () => void
  onShareCompare: () => Promise<boolean>
  selectedCompareIds: string[]
  onView: (id: string) => void
  onShop: () => void
  initialMessage?: string
  onInitialMessageHandled?: () => void
  darkTheme: boolean
  themeMode: "light" | "dark" | "system"
  onSetTheme: (mode: "light" | "dark" | "system") => void
}) {
  const [assistant, setAssistant, assistantHydrated] = usePersistedState<AssistantState>("assistant", INITIAL_ASSISTANT_STATE, isAssistantState)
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
  const bottomRef = useRef<HTMLDivElement>(null)
  const requestController = useRef<AbortController | null>(null)
  const busyRef = useRef(false)
  const byId = useMemo(() => new Map(products.map(product => [product.id, product])), [products])
  const activeConversation = assistant.conversations.find(conversation => conversation.id === assistant.activeId)
    ?? assistant.conversations[0]
  const messages = activeConversation?.messages ?? [WELCOME]
  const activeProjectIds = assistant.projectIdsByConversationId?.[activeConversation?.id ?? ""] ?? (assistant.projectIdsByConversationId ? [] : assistant.projectIds)
  const projectItems = activeProjectIds.map(id => byId.get(id)).filter((product): product is MerchantProduct => Boolean(product))
  const projectTotal = projectItems.reduce((sum, product) => sum + product.priceCents, 0)
  const activeMemory: AssistantMemory = assistant.memoryByConversationId?.[activeConversation?.id ?? ""] ?? EMPTY_MEMORY
  const activeViewedIds = assistant.viewedIdsByConversationId?.[activeConversation?.id ?? ""] ?? (assistant.viewedIdsByConversationId ? [] : assistant.viewedIds ?? [])
  const activeRejectedIds = assistant.rejectedProductIdsByConversationId?.[activeConversation?.id ?? ""] ?? []
  const viewedItems = activeViewedIds.map(id => byId.get(id)).filter((product): product is MerchantProduct => Boolean(product))
  const cartItems = cartLines.map(line => ({ ...line, product: byId.get(line.productId) })).filter((line): line is { productId: string; qty: number; unitPriceCents: number; product: MerchantProduct } => Boolean(line.product))
  const cartTotalCents = cartItems.reduce((sum, line) => sum + line.unitPriceCents * line.qty, 0)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, busy])

  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/assistant/status", { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("status unavailable")
        const body: unknown = await response.json()
        const status = typeof body === "object" && body !== null && "status" in body ? body.status : null
        setAiServiceStatus(status === "online" || status === "offline" || status === "not_configured" ? status : "offline")
      })
      .catch(() => { if (!controller.signal.aborted) setAiServiceStatus("offline") })
    return () => controller.abort()
  }, [])

  useEffect(() => () => requestController.current?.abort(), [])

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

  const send = useCallback(async (value = input) => {
    const text = value.trim()
    if (!text || busyRef.current || !activeConversation) return
    const conversationId = activeConversation.id
    busyRef.current = true
    const controller = new AbortController()
    requestController.current = controller
    setInput("")
    setBusy(true)
    setError("")
    setRetryPrompt("")
    const history = activeConversation.messages
      .filter(message => message.text && (message.role === "user" || message.role === "assistant"))
      .slice(-12)
      .map(message => ({ role: message.role, content: message.text ?? "" }))
    if (activeRejectedIds.length) {
      const rejectedSummary = activeRejectedIds.map(id => `do not recommend product ${id} (${byId.get(id)?.name ?? id})`).join("; ")
      history.push({ role: "user", content: `Please respect these exclusions: ${rejectedSummary}.` })
      if (history.length > 12) history.splice(0, history.length - 12)
    }
    const statedBudgetCents = extractStatedBudgetCents(text)
    const effectiveBudgetCents = statedBudgetCents ?? activeMemory.budgetCents
    const context = {
      ...(effectiveBudgetCents !== undefined ? { budgetCents: effectiveBudgetCents } : {}),
      preferredCategories: activeMemory.preferredCategories,
      preferredBrands: activeMemory.preferredBrands,
      ...(initialProductId ? { productId: initialProductId } : {}),
      cart: cartLines.map(line => ({ productId: line.productId, qty: line.qty })),
      viewedIds: activeViewedIds,
      comparedIds: selectedCompareIds,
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
      for (const block of response.blocks) {
        const id = `a-${Date.now()}-${next.length}`
        if (block.type === "text") next.push({ id, role: "assistant", text: block.text, offlineFallback: response.offlineFallback, toolTrace: response.toolTrace?.map(trace => ({ tool: trace.tool, resultSummary: trace.resultSummary, ok: trace.ok })) })
        if (block.type === "product_cards") next.push({ id, role: "assistant", productIds: block.productIds, reasons: block.reasons })
        if (block.type === "comparison_table") next.push({ id, role: "assistant", comparisonIds: block.productIds })
        if (block.type === "no_match") next.push({ id, role: "assistant", text: block.text, productIds: block.alternativeIds, noMatch: true, offlineFallback: response.offlineFallback })
        if (block.type === "clarifying_question") next.push({ id, role: "assistant", text: block.question, answers: block.answers })
        if (block.type === "shopping_project") next.push({ id, role: "assistant", projectTitle: block.title, productIds: block.productIds, budgetCents: block.budgetCents })
        if (block.type === "error") next.push({ id, role: "assistant", text: block.text, errorBlock: true })
      }
      if (response.suggestions?.length) next.push({ id: `suggestions-${Date.now()}`, role: "assistant", suggestions: response.suggestions })
      if (next.length) appendMessages(conversationId, next)
    } catch {
      if (controller.signal.aborted) {
        setError("Request stopped. You can send another message when ready.")
        setRetryPrompt(text)
      } else {
        setError("The assistant request could not be completed. Retry in a moment.")
        setRetryPrompt(text)
      }
    } finally {
      if (requestController.current === controller) requestController.current = null
      busyRef.current = false
      setBusy(false)
    }
  }, [byId, input, activeConversation, activeMemory, initialProductId, cartLines, activeViewedIds, activeRejectedIds, selectedCompareIds, setAssistant, products, appendMessages])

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
    void send(text)
  }, [initialMessage, assistantHydrated, send, onInitialMessageHandled])

  const newChat = () => {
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
    onView(id)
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
      const previousRejected = current.rejectedProductIdsByConversationId?.[activeConversation.id] ?? []
      const rejectedProductIdsByConversationId = { ...(current.rejectedProductIdsByConversationId ?? {}), [activeConversation.id]: [] }
      const allowMessages = previousRejected.map(id => ({ id: `u-allow-${id}-${Date.now()}`, role: "user" as const, text: `You can recommend product ${id} again.` }))
      return { ...current, memoryByConversationId, viewedIdsByConversationId, rejectedProductIdsByConversationId, viewedIds: [], conversations: current.conversations.map(conversation => conversation.id === activeConversation.id ? { ...conversation, messages: [...conversation.messages, ...allowMessages], updatedAt: Date.now() } : conversation) }
    })
  }

  const rejectProduct = (id: string) => {
    if (!activeConversation) return
    const product = byId.get(id)
    setAssistant(current => {
      const rejected = current.rejectedProductIdsByConversationId?.[activeConversation.id] ?? []
      if (rejected.includes(id)) return current
      const message = { id: `u-reject-${id}-${Date.now()}`, role: "user" as const, text: `Please do not recommend product ${id} (${product?.name ?? id}) in this conversation.` }
      return {
        ...current,
        rejectedProductIdsByConversationId: { ...(current.rejectedProductIdsByConversationId ?? {}), [activeConversation.id]: [...rejected, id] },
        conversations: current.conversations.map(conversation => conversation.id === activeConversation.id ? { ...conversation, updatedAt: Date.now(), messages: [...conversation.messages, message] } : conversation),
      }
    })
  }

  const allowProductAgain = (id: string) => {
    if (!activeConversation) return
    const product = byId.get(id)
    setAssistant(current => ({
      ...current,
      rejectedProductIdsByConversationId: { ...(current.rejectedProductIdsByConversationId ?? {}), [activeConversation.id]: (current.rejectedProductIdsByConversationId?.[activeConversation.id] ?? []).filter(item => item !== id) },
      conversations: current.conversations.map(conversation => conversation.id === activeConversation.id ? { ...conversation, updatedAt: Date.now(), messages: [...conversation.messages, { id: `u-allow-${id}-${Date.now()}`, role: "user" as const, text: `You can recommend product ${id} (${product?.name ?? id}) again.` }] } : conversation),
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
      if (product.stock > 0) {
        onAddToCart(product.id)
        trackEvent({ type: "add_to_cart", productId: product.id })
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

  return (
    <div data-theme={darkTheme ? "dark" : "light"} className="min-h-screen bg-[var(--rz-bg)] text-[var(--rz-text)]">
      <header className="sticky top-0 z-30 border-b border-[var(--rz-border)] bg-[var(--rz-surface)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3 px-4 py-3 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button onClick={onShop} aria-label="Return to Rezalee storefront" className="shrink-0"><Wordmark /></button>
            <span className="hidden rounded-full bg-[var(--rz-purple-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--rz-purple)] sm:inline-flex">AI Mode</span>
            <span role="status" aria-live="polite" className="inline-flex rounded-full border border-[var(--rz-border)] px-2 py-1.5 text-[10px] sm:px-3 sm:text-xs">{aiServiceStatus === "checking" ? "AI checking" : aiServiceStatus === "online" ? "AI online" : aiServiceStatus === "not_configured" ? "AI setup needed" : "AI offline"}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button onClick={() => setHistoryOpen(value => !value)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs lg:hidden" aria-expanded={historyOpen}>History</button>
            <button onClick={() => setContextOpen(value => !value)} aria-expanded={contextOpen} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Memory & Context</button><label className="sr-only" htmlFor="ai-theme">Color theme</label><select id="ai-theme" aria-label="Color theme" value={themeMode} onChange={event => onSetTheme(event.target.value as "light" | "dark" | "system")} className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-2 text-xs"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select>
            <button onClick={onOpenCompare} disabled={selectedCompareIds.length < 2} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Compare {selectedCompareIds.length}</button>
            <span className="relative grid h-10 w-10 place-items-center rounded-full border border-[var(--rz-border)] text-sm" aria-label={`${cartCount} items in cart`}>🛒{cartCount > 0 && <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-[var(--rz-orange)] text-xs text-white">{cartCount}</span>}</span>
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
                {CATEGORIES.map(category => <button key={category.label} onClick={() => send(category.prompt)} disabled={busy} className="min-h-10 rounded-full border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 text-xs font-medium transition hover:border-[var(--rz-orange)] hover:text-[var(--rz-orange)] disabled:opacity-50">{category.label}</button>)}
              </div>
            </div>

            <div aria-live="polite" className="space-y-5">
              {messages.map(message => (
                <article key={message.id} className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                  {message.role === "assistant" && <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--rz-green)] text-sm font-bold text-[var(--rz-bg)]">R</div>}
                  <div className={`min-w-0 max-w-[min(100%,48rem)] rounded-2xl p-4 sm:p-5 ${message.role === "user" ? "bg-[var(--rz-green)] text-[var(--rz-bg)]" : "border border-[var(--rz-border)] bg-[var(--rz-surface)]"}`}>
                    {message.role === "user" && <><p className="mb-1 text-xs opacity-70">You</p>{activeConversation?.messages.at(-1)?.id === message.id && <button type="button" onClick={() => editLastUserMessage(message.id, message.text ?? "")} className="mb-2 min-h-8 rounded-md border border-white/30 px-2 text-[11px] underline">Edit message</button>}</>}
                    {message.text && <p className={`text-sm leading-6 ${message.errorBlock ? "text-[var(--rz-danger)]" : ""}`}>{message.text}</p>}
                    {message.projectTitle && <div className="mb-2 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"><p className="text-xs font-semibold uppercase tracking-wide text-[var(--rz-orange)]">Shopping project</p><p className="mt-1 font-semibold">{message.projectTitle}</p>{message.budgetCents !== undefined && <p className="mt-1 text-xs text-[var(--rz-muted)]">Target budget: {money(message.budgetCents)}</p>}</div>}
                    {message.productIds && message.productIds.length > 0 && <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{message.productIds.map(id => {
                      const product = byId.get(id)
                      if (!product) return null
                      return <div key={id} className="overflow-hidden rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)]">
                        <button onClick={() => handleView(id)} className="block w-full text-left"><Photo src={product.imageUrl} alt={product.name} className="aspect-[4/3] w-full" /><div className="p-3"><p className="text-xs text-[var(--rz-muted)]">{product.category} · {product.brand}</p><p className="mt-1 font-medium leading-snug">{product.name}</p><p className="mt-1 text-sm font-semibold">{money(product.priceCents)}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.stock > 0 ? `${product.stock} in stock` : "Currently out of stock"}</p>{activeMemory.budgetCents !== undefined && product.priceCents > activeMemory.budgetCents && <p className="mt-2 inline-flex rounded-full bg-[var(--rz-warning-soft)] px-2 py-1 text-[10px] font-semibold text-[var(--rz-warning)]">Over your stated budget</p>}{message.reasons?.[id] && <p className="mt-2 line-clamp-2 text-xs text-[var(--rz-muted)]">{message.reasons[id]}</p>}</div></button>
                        <div className="flex flex-wrap gap-2 border-t border-[var(--rz-border)] p-2"><button onClick={() => { onAddToCart(id); trackEvent({ type: "add_to_cart", productId: id }) }} disabled={product.stock < 1 || cartPending} className="min-h-10 flex-1 rounded-lg bg-[var(--rz-green)] px-2 text-xs font-medium text-[var(--rz-bg)] disabled:opacity-40">Add to cart</button><button onClick={() => handleCompare(id)} aria-pressed={selectedCompareIds.includes(id)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">{selectedCompareIds.includes(id) ? "✓ Compared" : "Compare"}</button><button onClick={() => handleView(id)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">View details</button><button onClick={() => addProject(id)} aria-pressed={activeProjectIds.includes(id)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs" aria-label="Save to shopping project">{activeProjectIds.includes(id) ? "✓ Saved" : "+ Save"}</button><button onClick={() => activeRejectedIds.includes(id) ? allowProductAgain(id) : rejectProduct(id)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-2 text-[11px]" aria-label={activeRejectedIds.includes(id) ? "Allow this product again" : "Not interested in this product"}>{activeRejectedIds.includes(id) ? "Undo avoid" : "Not for me"}</button></div>
                      </div>
                    })}</div>}
                    {message.comparisonIds && message.comparisonIds.length > 1 && <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[28rem] text-left text-xs"><thead><tr className="border-b border-[var(--rz-border)] text-[var(--rz-muted)]"><th className="py-2 pr-3">Feature</th>{message.comparisonIds.map(id => <th key={id} className="py-2 pr-3">{byId.get(id)?.name ?? "Unavailable product"}</th>)}</tr></thead><tbody>{["price", "stock", "brand", "kind"].map(key => <tr key={key} className="border-b border-[var(--rz-border)]/60"><td className="py-2 pr-3 capitalize text-[var(--rz-muted)]">{key}</td>{message.comparisonIds!.map(id => { const product = byId.get(id); if (!product) return <td key={id}>—</td>; const value = key === "price" ? money(product.priceCents) : key === "stock" ? `${product.stock}` : key === "brand" ? product.brand : product.kind; return <td key={id} className="py-2 pr-3">{value}</td> })}</tr>)}</tbody></table></div>}
                    {message.answers && message.answers.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{message.answers.map(answer => <button key={answer} onClick={() => send(answer)} className="min-h-9 rounded-full border border-[var(--rz-border)] px-3 py-1.5 text-xs hover:border-[var(--rz-orange)]">{answer}</button>)}</div>}{message.suggestions && message.suggestions.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{message.suggestions.map(answer => <button key={answer} onClick={() => send(answer)} disabled={busy} className="min-h-9 rounded-full border border-[var(--rz-orange)]/40 px-3 py-1.5 text-xs text-[var(--rz-orange)] disabled:opacity-50">{answer}</button>)}</div>}{message.offlineFallback && <p className="mt-3 inline-flex rounded-full bg-[var(--rz-bg)] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--rz-muted)]">AI unavailable · offline suggestions</p>}{message.toolTrace && message.toolTrace.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{message.toolTrace.map((trace, index) => <span key={`${trace.tool}-${index}`} className="rounded-full border border-[var(--rz-border)] px-2 py-1 text-[10px] text-[var(--rz-muted)]">{trace.ok ? "✓" : "!"} {trace.tool.replaceAll("_", " ")}</span>)}</div>}
                  </div>
                  {message.role === "user" && <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--rz-orange)] text-xs font-bold text-white">You</div>}
                </article>
              ))}
              {busy && <div className="flex gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--rz-green)] text-sm font-bold text-[var(--rz-bg)]">R</div><div className="flex items-center gap-2 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 py-3"><span className="h-2 w-2 animate-pulse rounded-full bg-[var(--rz-orange)]"/><span className="text-xs text-[var(--rz-muted)]">Checking catalog and preparing an answer…</span><button onClick={stop} className="ml-2 min-h-8 rounded-md border border-[var(--rz-border)] px-2 text-xs">Stop</button></div></div>}
              {compareNotice && <p role="status" className="rounded-lg border border-[var(--rz-border)] px-3 py-2 text-xs text-[var(--rz-muted)]">{compareNotice}</p>}
              {error && <div role="alert" className="rounded-xl border border-red-300 bg-[var(--rz-danger-soft)] p-4 text-sm text-[var(--rz-danger)]"><p>{error}</p><button onClick={() => send(retryPrompt)} className="mt-2 min-h-9 rounded-lg border border-red-300 px-3 text-xs font-semibold">Retry request</button></div>}
              <div ref={bottomRef} />
            </div>

            {messages.length <= 1 && <section className="mt-8"><p className="mb-3 text-center text-xs font-semibold uppercase tracking-[.16em] text-[var(--rz-muted)]">Try a starting point</p><div className="grid gap-2 sm:grid-cols-2">{PROMPTS.map(prompt => <button key={prompt} onClick={() => send(prompt)} disabled={busy} className="min-h-12 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 py-3 text-left text-sm transition hover:border-[var(--rz-orange)] disabled:opacity-50">{prompt} <span className="float-right text-[var(--rz-orange)]">↗</span></button>)}</div></section>}
          </section>

          {projectItems.length > 0 && <section className="mx-auto mt-10 max-w-4xl rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-muted)]">Saved shopping project</p><p className="mt-1 text-sm">{projectItems.length} products · {money(projectTotal)} · current catalog prices</p></div><button onClick={addAllToCart} disabled={cartPending} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs font-semibold">Add individually</button><button onClick={() => void onAddBundle({ items: projectItems.filter(product => product.stock > 0).map(product => ({ productId: product.id, qty: 1 })), discountPct: 0, explanation: "Customer-curated setup. Server quote and stock/policy checks are applied before adding to cart." })} disabled={cartPending || projectItems.filter(product => product.stock > 0).length < 2} className="min-h-10 rounded-lg bg-[var(--rz-orange-action)] px-3 text-xs font-semibold text-[var(--rz-bg)]">Quote setup</button></div><div className="mt-4 grid gap-3 sm:grid-cols-2">{projectItems.map(product => <div key={product.id} className="flex items-center gap-3 border-t border-[var(--rz-border)] pt-3"><Photo src={product.imageUrl} alt={product.name} className="h-14 w-14 rounded-lg"/><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{product.name}</p><p className="text-xs text-[var(--rz-muted)]">{money(product.priceCents)}</p></div><button onClick={() => addProject(product.id)} className="min-h-9 px-2 text-xs underline">Remove</button></div>)}</div></section>}
        </main>
      </div>

      {contextOpen && <>
        <button aria-label="Close memory and context panel" className="fixed inset-0 z-30 bg-black/30 lg:bg-transparent" onClick={() => setContextOpen(false)} />
        <aside aria-label="Memory and context" className="fixed inset-y-0 right-0 z-40 w-[min(92vw,360px)] overflow-y-auto border-l border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 pt-20 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-orange)]">This conversation</p><h2 className="mt-1 text-xl font-semibold">Memory & Context</h2></div><button onClick={() => setContextOpen(false)} aria-label="Close context panel" className="min-h-10 min-w-10 rounded-lg border border-[var(--rz-border)]">×</button></div>
          <p className="mt-2 text-xs leading-5 text-[var(--rz-muted)]">Only preferences you enter and actions you take are used. Product prices and stock are re-read from the catalog on the server.</p>
          <div className="mt-6 space-y-4">
            <label className="block text-xs font-semibold">Stated budget (USD)<input type="number" min="1" max="1000000" value={activeMemory.budgetCents === undefined ? "" : (activeMemory.budgetCents / 100).toString()} onChange={event => { const value = Number(event.target.value); updateMemory({ budgetCents: Number.isSafeInteger(Math.round(value * 100)) && value > 0 ? Math.round(value * 100) : undefined }) }} placeholder="Not set" className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm font-normal" /></label>
            <label className="block text-xs font-semibold">Preferred categories<input value={activeMemory.preferredCategories.join(", ")} onChange={event => updateMemory({ preferredCategories: event.target.value.split(",").map(item => item.trim()).filter(Boolean).slice(0, 10) })} placeholder="Audio, Computing" className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm font-normal" /></label>
            <label className="block text-xs font-semibold">Preferred brands<input value={activeMemory.preferredBrands.join(", ")} onChange={event => updateMemory({ preferredBrands: event.target.value.split(",").map(item => item.trim()).filter(Boolean).slice(0, 10) })} placeholder="Brand names you stated" className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm font-normal" /></label>
            <button onClick={clearContext} className="min-h-10 w-full rounded-lg border border-red-300 px-3 text-xs font-semibold text-[var(--rz-danger)]">Clear saved preferences & viewed history</button>
          </div>
          <section className="mt-7 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Cart context</h3>{cartItems.length ? cartItems.map(line => <p key={line.productId} className="mt-2 text-xs text-[var(--rz-muted)]">{line.product.name} × {line.qty}</p>) : <p className="mt-2 text-xs text-[var(--rz-muted)]">Your cart is empty.</p>}<p className="mt-3 text-xs text-[var(--rz-muted)]">Current cart value: {money(cartTotalCents)}. {activeMemory.budgetCents !== undefined ? (cartTotalCents <= activeMemory.budgetCents ? "Within your stated budget." : "Over your stated budget.") : "Set a budget above to compare this total."}</p></section>
          <section className="mt-6 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Avoided products</h3>{activeRejectedIds.length ? activeRejectedIds.map(id => { const product = byId.get(id); return <div key={id} className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="truncate">{product?.name ?? id}</span><button onClick={() => allowProductAgain(id)} className="min-h-8 px-2 underline">Allow again</button></div> }) : <p className="mt-2 text-xs text-[var(--rz-muted)]">No products excluded from this conversation.</p>}</section>
    <section className="mt-6 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Recently viewed</h3>{viewedItems.length ? viewedItems.slice(0, 8).map(product => <div key={product.id} className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="truncate">{product.name}</span><button onClick={() => setAssistant(current => ({ ...current, viewedIdsByConversationId: { ...(current.viewedIdsByConversationId ?? {}), [activeConversation.id]: (current.viewedIdsByConversationId?.[activeConversation.id] ?? activeViewedIds).filter(id => id !== product.id) } }))} className="min-h-8 px-2 underline">Remove</button></div>) : <p className="mt-2 text-xs text-[var(--rz-muted)]">No viewed products recorded yet.</p>}</section>
          <section className="mt-6 border-t border-[var(--rz-border)] pt-5"><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Compared products</h3><button onClick={() => void shareCompare()} disabled={selectedCompareIds.length < 2} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-2 text-xs disabled:opacity-40">Copy share link</button></div>{selectedCompareIds.length ? selectedCompareIds.map(id => <div key={id} className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="truncate text-[var(--rz-muted)]">{byId.get(id)?.name ?? id}</span><button onClick={() => onCompare(id)} className="min-h-8 px-2 underline">Remove</button></div>) : <p className="mt-2 text-xs text-[var(--rz-muted)]">No products selected for comparison.</p>}</section>
          {initialProductId && <p className="mt-5 rounded-lg bg-[var(--rz-bg)] p-3 text-xs">Product in focus: {byId.get(initialProductId)?.name ?? initialProductId}</p>}
        </aside>
      </>}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--rz-border)] bg-[var(--rz-surface)]/95 px-3 pb-2 pt-3 backdrop-blur sm:px-5">
        <form onSubmit={event => { event.preventDefault(); void send() }} className="mx-auto flex max-w-4xl items-center gap-2 rounded-2xl border border-[var(--rz-border)] rz-ai-soft p-2 shadow-lg shadow-black/5">
          <input value={input} onChange={event => setInput(event.target.value)} placeholder="Describe your goal, budget, or product…" className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none" disabled={busy}/>
          <button type="submit" disabled={busy || !input.trim()} className="min-h-10 rounded-xl bg-[var(--rz-orange)] px-4 text-sm font-semibold text-white disabled:opacity-40">Send</button>{busy && <button type="button" onClick={stop} className="min-h-10 rounded-xl border border-[var(--rz-border)] px-3 text-xs">Stop</button>}
        </form>
        <p className="pt-2 text-center text-xs text-[var(--rz-muted)]">Catalog-grounded assistant · recommendations use current product records · no real payment is collected</p>
      </div>
    </div>
  )
}
