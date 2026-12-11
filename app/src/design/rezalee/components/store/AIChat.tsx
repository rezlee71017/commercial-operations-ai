"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { CartLine, MerchantProduct } from "../../types"
import { sendMessage } from "../../data/chatAdapter"
import { createAssistantConversation, deleteAssistantConversation, extractStatedBudget, reduceAssistantContext, renameAssistantConversation } from "../../data/assistantState"
import { trackEvent } from "../../data/events"
import { money } from "../../data/api"
import { usePersistedState } from "../../hooks/usePersistedState"
import { isAssistantState, type AssistantMessage, type AssistantContextState, type AssistantState } from "../../data/persistence"
import { Photo, Wordmark } from "../shared/UI"
import Icon from "../shared/Icon"

type Msg = AssistantMessage

const WELCOME: Msg = {
  id: "welcome",
  role: "assistant",
  text: "Hi, I'm REZLEE's shopping assistant. Tell me what you're trying to accomplish, your budget, or the products you're considering. I'll work from the current catalog and clearly distinguish confirmed compatibility from unknown details.",
}
const WELCOME_MESSAGES: Msg[] = [WELCOME]

const EMPTY_CONTEXT: AssistantContextState = { preferredCategories: [], preferredBrands: [], viewedProductIds: [] }

const INITIAL_ASSISTANT_STATE: AssistantState = {
  activeId: "welcome-conversation",
  conversations: [{ id: "welcome-conversation", title: "New shopping conversation", updatedAt: 0, messages: [WELCOME] }],
  projectIds: [],
  context: { preferredCategories: [], preferredBrands: [], viewedProductIds: [] },
}

const PROMPTS = [
  "Find headphones for commuting",
  "Compare phones under $700",
  "Build a portable work setup",
  "Find a camera for travel",
  "Build a creator starter bundle",
]

const FOLLOW_UPS = ["Show a cheaper option", "Compare these options", "What goes well with it?"]

const CATEGORIES = [
  { label: "Discover products", prompt: "Help me discover products that fit my needs" },
  { label: "Compare options", prompt: "Help me compare the best matching options" },
  { label: "Build a bundle", prompt: "Build a compatible bundle for my goal and budget" },
]

function makeConversation(id: string): AssistantState["conversations"][number] {
  return createAssistantConversation(id, WELCOME)
}

function ContextPanel({ context, cartLines, products, cartTotalCents, compareIds, onBudget, onCategories, onBrands, onRemoveViewed, onRemoveCompared, onSetCartLineQuantity, onRemoveCartLine, onClear }: {
  context: AssistantContextState
  cartLines: CartLine[]
  products: Map<string, MerchantProduct>
  cartTotalCents: number
  compareIds: string[]
  onBudget: (value: number | undefined) => void
  onCategories: (value: string[]) => void
  onBrands: (value: string[]) => void
  onRemoveViewed: (id: string) => void
  onRemoveCompared: (id: string) => void
  onSetCartLineQuantity: (productId: string, unitPriceCents: number, quantity: number) => void
  onRemoveCartLine: (productId: string, unitPriceCents: number) => void
  onClear: () => void
}) {
  const updateList = (value: string) => value.split(",").map(item => item.trim()).filter(Boolean).slice(0, 10)
  return <div className="space-y-5">
    <div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-muted)]">Memory & Context</p><p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">Only details you stated or actions recorded in this store. Clear context keeps the active cart unchanged.</p></div>
    <label className="block text-xs font-medium">Your budget (USD)<input inputMode="decimal" defaultValue={context.budgetDollars?.toString() ?? ""} key={`budget-${context.budgetDollars ?? "none"}`} onBlur={event => { const raw = event.target.value.trim(); const value = Number(raw); onBudget(raw && Number.isFinite(value) && value > 0 ? value : undefined) }} placeholder="Not stated" className="mt-2 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm" /></label>
    <label className="block text-xs font-medium">Preferred categories<input defaultValue={context.preferredCategories.join(", ")} key={`categories-${context.preferredCategories.join("|")}`} onBlur={event => onCategories(updateList(event.target.value))} placeholder="e.g. Audio, Computing" className="mt-2 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm" /></label>
    <label className="block text-xs font-medium">Preferred brands<input defaultValue={context.preferredBrands.join(", ")} key={`brands-${context.preferredBrands.join("|")}`} onBlur={event => onBrands(updateList(event.target.value))} placeholder="Comma-separated brands" className="mt-2 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm" /></label>
    <section><h3 className="text-xs font-semibold">Cart</h3>{cartLines.length ? <><p className="mt-1 text-xs text-[var(--rz-muted)]">{cartLines.reduce((sum, line) => sum + line.qty, 0)} items · {money(cartTotalCents)}</p>{context.budgetDollars !== undefined && <p className={`mt-1 text-xs ${cartTotalCents > context.budgetDollars * 100 ? "text-[var(--rz-orange)]" : "text-[var(--rz-muted)]"}`}>Catalog total is {cartTotalCents > context.budgetDollars * 100 ? "over" : "within"} your stated budget by {money(Math.abs(cartTotalCents - context.budgetDollars * 100))}.</p>}{cartLines.map(line => <div key={`${line.productId}-${line.unitPriceCents}`} className="mt-3 border-t border-[var(--rz-border)] pt-2"><p className="text-xs">{products.get(line.productId)?.name ?? "Unavailable product"}</p><div className="mt-1 flex items-center justify-between gap-2"><span className="text-xs text-[var(--rz-muted)]">{line.qty} × {money(line.unitPriceCents)}</span><div className="flex items-center gap-1"><button disabled={line.qty <= 1} onClick={() => onSetCartLineQuantity(line.productId, line.unitPriceCents, line.qty - 1)} aria-label="Decrease quantity" className="min-h-8 min-w-8 rounded border border-[var(--rz-border)] disabled:opacity-40">−</button><button disabled={(products.get(line.productId)?.stock ?? 0) <= line.qty + cartLines.filter(other => other.productId === line.productId && other.unitPriceCents !== line.unitPriceCents).reduce((sum, other) => sum + other.qty, 0)} onClick={() => onSetCartLineQuantity(line.productId, line.unitPriceCents, line.qty + 1)} aria-label="Increase quantity" className="min-h-8 min-w-8 rounded border border-[var(--rz-border)] disabled:opacity-40">+</button><button onClick={() => onRemoveCartLine(line.productId, line.unitPriceCents)} className="min-h-8 px-2 text-xs underline">Remove</button></div></div></div>)}</> : <p className="mt-1 text-xs text-[var(--rz-muted)]">Your cart is empty.</p>}</section>
    <section><h3 className="text-xs font-semibold">Recently viewed</h3>{context.viewedProductIds.length ? context.viewedProductIds.map(id => <div key={id} className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="truncate">{products.get(id)?.name ?? id}</span><button onClick={() => onRemoveViewed(id)} aria-label={`Remove ${products.get(id)?.name ?? id} from viewed context`} className="min-h-8 px-2 underline">Remove</button></div>) : <p className="mt-1 text-xs text-[var(--rz-muted)]">No viewed products recorded.</p>}</section>
    <section><h3 className="text-xs font-semibold">Compared products</h3>{compareIds.length ? compareIds.map(id => <div key={id} className="mt-2 flex items-center justify-between gap-2 text-xs"><span className="truncate">{products.get(id)?.name ?? id}</span><button onClick={() => onRemoveCompared(id)} aria-label={`Remove ${products.get(id)?.name ?? id} from comparison context`} className="min-h-8 px-2 underline">Remove</button></div>) : <p className="mt-1 text-xs text-[var(--rz-muted)]">No compared products selected.</p>}</section>
    <button onClick={onClear} className="min-h-10 w-full rounded-lg border border-[var(--rz-border)] px-3 text-xs font-medium">Clear context</button>
  </div>
}

export default function AIChat({
  products,
  cartLines,
  onSetCartLineQuantity,
  onRemoveCartLine,
  initialProductId = "",
  cartCount,
  onAddToCart,
  onCompare,
  onOpenCompare,
  selectedCompareIds,
  onView,
  onShop,
  initialMessage = "",
  onInitialMessageHandled,
  darkTheme,
  onToggleTheme,
}: {
  products: MerchantProduct[]
  cartLines: CartLine[]
  onSetCartLineQuantity: (productId: string, unitPriceCents: number, quantity: number) => void
  onRemoveCartLine: (productId: string, unitPriceCents: number) => void
  initialProductId?: string
  cartCount: number
  onAddToCart: (id: string) => void
  onCompare: (id: string) => void
  onOpenCompare: () => void
  selectedCompareIds: string[]
  onView: (id: string) => void
  onShop: () => void
  initialMessage?: string
  onInitialMessageHandled?: () => void
  darkTheme: boolean
  onToggleTheme: () => void
}) {
  const [assistant, setAssistant, assistantHydrated] = usePersistedState<AssistantState>("assistant", INITIAL_ASSISTANT_STATE, isAssistantState)
  const [input, setInput] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [retryPrompt, setRetryPrompt] = useState("")
  const [historyOpen, setHistoryOpen] = useState(false)
  const [contextOpen, setContextOpen] = useState(false)
  const [editingConversationId, setEditingConversationId] = useState("")
  const [renameValue, setRenameValue] = useState("")
  const abortRef = useRef<AbortController | null>(null)
  const [attachmentName, setAttachmentName] = useState("")
  const [compareNotice, setCompareNotice] = useState("")
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const byId = useMemo(() => new Map(products.map(product => [product.id, product])), [products])
  const activeConversation = assistant.conversations.find(conversation => conversation.id === assistant.activeId)
    ?? assistant.conversations[0]
  const messages = activeConversation?.messages ?? WELCOME_MESSAGES
  const projectItems = assistant.projectIds.map(id => byId.get(id)).filter((product): product is MerchantProduct => Boolean(product))
  const projectTotal = projectItems.reduce((sum, product) => sum + product.priceCents, 0)
  const context: AssistantContextState = assistant.context ?? EMPTY_CONTEXT
  const contextBudgetCents = context.budgetDollars === undefined ? undefined : Math.round(context.budgetDollars * 100)
  const cartTotalCents = cartLines.reduce((sum, line) => sum + line.qty * line.unitPriceCents, 0)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, busy])

  useEffect(() => {
    if (!assistantHydrated) return
    const validIds = new Set(products.map(product => product.id))
    setAssistant(current => {
      const conversations = current.conversations.map(conversation => ({
        ...conversation,
        messages: conversation.messages.map(message => ({
          ...message,
          productIds: message.productIds?.filter(id => validIds.has(id)),
          comparisonIds: message.comparisonIds?.filter(id => validIds.has(id)),
        })),
      }))
      const projectIds = current.projectIds.filter(id => validIds.has(id))
      const activeId = conversations.some(conversation => conversation.id === current.activeId)
        ? current.activeId
        : conversations[0]?.id ?? INITIAL_ASSISTANT_STATE.activeId
      return { ...current, conversations: conversations.length ? conversations : [makeConversation(INITIAL_ASSISTANT_STATE.activeId)], activeId, projectIds }
    })
  }, [products, setAssistant, assistantHydrated])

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
    const conversation = assistant.conversations.find(item => item.id === assistant.activeId)
    if (!text || busy || !conversation) return
    const conversationId = conversation.id
    const statedBudget = extractStatedBudget(text)
    const requestBudget = statedBudget ?? context.budgetDollars
    if (statedBudget !== undefined) setAssistant(current => ({ ...current, context: reduceAssistantContext(current.context, { budgetDollars: statedBudget }) }))
    const controller = new AbortController()
    abortRef.current = controller
    setInput("")
    setBusy(true)
    setError("")
    setRetryPrompt("")
    setAssistant(current => ({
      ...current,
      conversations: current.conversations.map(item => item.id !== conversationId ? item : {
        ...item,
        title: item.title === "New shopping conversation" ? text.slice(0, 48) : item.title,
        updatedAt: Date.now(),
        messages: [...item.messages, { id: `u-${Date.now()}`, role: "user", text }],
      }),
    }))
    try {
      const history = conversation.messages.filter(message => message.role === "user" || message.role === "assistant")
        .filter(message => message.text).slice(-20)
        .map(message => ({ role: message.role, content: message.text ?? "" }))
      const response = await sendMessage({
        sessionId: `local-preview-${conversationId}`,
        message: text,
        history,
        context: {
          ...(requestBudget === undefined ? {} : { budgetDollars: requestBudget }),
          preferredCategories: context.preferredCategories,
          preferredBrands: context.preferredBrands,
          cart: cartLines.slice(0, 10).map(line => ({ productId: line.productId, qty: line.qty })),
          viewedProductIds: [...context.viewedProductIds, ...(initialProductId ? [initialProductId] : [])].slice(-5),
          comparedProductIds: selectedCompareIds.slice(0, 5),
        },
      }, products, controller.signal)
      if (controller.signal.aborted) return
      const next: Msg[] = []
      for (const block of response.blocks) {
        const id = `a-${Date.now()}-${next.length}`
        if (block.type === "text") next.push({ id, role: "assistant", text: block.text, offline: response.source === "offline" })
        if (block.type === "product_cards") next.push({ id, role: "assistant", productIds: block.productIds, reasons: block.reasons, offline: response.source === "offline" })
        if (block.type === "comparison_table") next.push({ id, role: "assistant", comparisonIds: block.productIds, offline: response.source === "offline" })
        if (block.type === "no_match") next.push({ id, role: "assistant", text: block.text, productIds: block.alternativeIds, noMatch: true, offline: response.source === "offline" })
        if (block.type === "clarifying_question") next.push({ id, role: "assistant", text: block.question, answers: block.answers, offline: response.source === "offline" })
        if (block.type === "shopping_project") next.push({ id, role: "assistant", projectTitle: block.title, productIds: block.productIds, budgetCents: block.budgetCents, offline: response.source === "offline" })
        if (block.type === "error") next.push({ id, role: "assistant", text: block.text, errorBlock: true, offline: response.source === "offline" })
      }
      if (next.length) appendMessages(conversationId, next)
    } catch (requestError) {
      if (!(requestError instanceof Error && requestError.name === "AbortError")) {
        setError("The assistant is unavailable. Your request was not completed.")
        setRetryPrompt(text)
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      setBusy(false)
    }
  }, [input, busy, assistant.conversations, assistant.activeId, context, cartLines, selectedCompareIds, products, setAssistant, initialProductId, appendMessages])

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
    if (initialProductId) setAssistant(current => ({ ...current, context: { ...(current.context ?? { preferredCategories: [], preferredBrands: [], viewedProductIds: [] }), viewedProductIds: [...new Set([...(current.context?.viewedProductIds ?? []), initialProductId])].slice(-20) } }))
    onInitialMessageHandled?.()
    void send(text)
  }, [initialMessage, initialProductId, assistantHydrated, send, onInitialMessageHandled, setAssistant])

  const newChat = () => {
    const id = `conversation-${Date.now()}`
    setAssistant(current => ({ ...current, activeId: id, conversations: [makeConversation(id), ...current.conversations].slice(0, 30) }))
    setInput("")
    setError("")
    setRetryPrompt("")
    setHistoryOpen(false)
  }

  const stop = () => abortRef.current?.abort()

  const updateContext = (patch: Partial<AssistantContextState>) => setAssistant(current => ({
    ...current,
    context: reduceAssistantContext(current.context, patch),
  }))

  const handleView = (id: string) => {
    updateContext({ viewedProductIds: [...new Set([...context.viewedProductIds, id])].slice(-20) })
    onView(id)
  }

  const deleteConversation = (id: string) => {
    setAssistant(current => deleteAssistantConversation(current, id, makeConversation(`conversation-${Date.now()}`)))
  }

  const saveRename = (id: string) => {
    const title = renameValue.trim().slice(0, 60)
    if (title) setAssistant(current => renameAssistantConversation(current, id, title))
    setEditingConversationId("")
  }

  const clearContext = () => {
    updateContext({ budgetDollars: undefined, preferredCategories: [], preferredBrands: [], viewedProductIds: [] })
    selectedCompareIds.forEach(onCompare)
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

  const addProject = (id: string) => setAssistant(current => ({
    ...current,
    projectIds: current.projectIds.includes(id) ? current.projectIds.filter(item => item !== id) : [...current.projectIds, id],
  }))

  const addAllToCart = () => {
    projectItems.forEach(product => {
      if (product.stock > 0) {
        onAddToCart(product.id)
        trackEvent({ type: "add_to_cart", productId: product.id })
      }
    })
  }

  const renderConversationSidebar = () => (
    <>
          <button onClick={newChat} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--rz-green)] px-4 text-sm font-semibold text-white"><Icon name="plus" size={17} />New chat</button>
          <div className="mt-6 flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-[.15em] text-[var(--rz-muted)]">Recent conversations</p><span className="text-xs text-[var(--rz-muted)]">{assistant.conversations.length}</span></div>
          <nav aria-label="Conversation history" className="mt-3 space-y-1">
            {assistant.conversations.map(conversation => <div key={conversation.id} className={`rounded-lg px-2 py-2 ${conversation.id === activeConversation?.id ? "bg-[var(--rz-bg)] ring-1 ring-[var(--rz-border)]" : ""}`}>
              {editingConversationId === conversation.id ? <div className="space-y-2"><input aria-label="Conversation title" value={renameValue} onChange={event => setRenameValue(event.target.value)} maxLength={60} className="min-h-9 w-full rounded border border-[var(--rz-border)] bg-[var(--rz-surface)] px-2 text-xs" /><div className="flex gap-2"><button onClick={() => saveRename(conversation.id)} className="text-xs underline">Save</button><button onClick={() => setEditingConversationId("")} className="text-xs underline">Cancel</button></div></div> : <><button onClick={() => { setAssistant(current => ({ ...current, activeId: conversation.id })); setHistoryOpen(false); setError("") }} aria-current={conversation.id === activeConversation?.id ? "page" : undefined} className="min-h-9 w-full text-left text-sm"><span className="block truncate">{conversation.title}</span><span className="mt-1 block text-xs font-normal text-[var(--rz-muted)]">{conversation.messages.filter(message => message.role === "user").length} messages</span></button><div className="mt-1 flex gap-3"><button onClick={() => { setEditingConversationId(conversation.id); setRenameValue(conversation.title) }} className="min-h-7 text-xs text-[var(--rz-muted)] underline">Rename</button><button onClick={() => deleteConversation(conversation.id)} className="min-h-7 text-xs text-[var(--rz-muted)] underline">Delete</button></div></>}
            </div>)}
          </nav>
          <div className="mt-7 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"><p className="text-xs font-semibold text-[var(--rz-text)]">Your shopping project</p><p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">Saved products stay here across navigation and reloads.</p><p className="mt-2 text-xs text-[var(--rz-muted)]">{projectItems.length} saved products</p></div>
    </>
  )

  return (
    <div data-theme={darkTheme ? "dark" : "light"} className="min-h-screen bg-[var(--rz-bg)] text-[var(--rz-text)]">
      <header className="sticky top-0 z-30 border-b border-[var(--rz-border)] bg-[var(--rz-surface)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3 px-4 py-3 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button onClick={onShop} aria-label="Back to store" className="flex shrink-0 items-center gap-2"><Wordmark /><span className="hidden text-xs text-[var(--rz-muted)] sm:inline">Back to store</span></button>
            <span className="hidden rounded-full bg-[var(--rz-green)] px-3 py-1.5 text-xs font-semibold text-white sm:inline-flex">AI Mode</span>
            <span className="hidden rounded-full border border-[var(--rz-border)] px-3 py-1.5 text-xs text-[var(--rz-muted)] sm:inline-flex">SYNTHETIC DEMO DATA</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button onClick={() => setHistoryOpen(value => !value)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs xl:hidden" aria-expanded={historyOpen}>Chats</button><button onClick={() => setContextOpen(value => !value)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs xl:hidden" aria-expanded={contextOpen}>Context</button>
            <button onClick={onToggleTheme} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs" aria-label="Toggle theme">{darkTheme ? "☀ Light" : "☾ Dark"}</button>
            <button onClick={onOpenCompare} disabled={selectedCompareIds.length < 2} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Compare {selectedCompareIds.length}</button>
            <span className="relative grid h-10 w-10 place-items-center rounded-full border border-[var(--rz-border)] text-sm" aria-label={`${cartCount} items in cart`}>🛒{cartCount > 0 && <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-[var(--rz-orange)] text-xs text-white">{cartCount}</span>}</span>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1500px] lg:min-h-[calc(100vh-65px)] xl:grid-cols-[230px_minmax(0,1fr)_290px]">
        <aside className="hidden border-r border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 xl:block xl:p-5">{renderConversationSidebar()}</aside>

        <main className="min-w-0 px-4 pb-36 pt-7 sm:px-6 lg:px-10 lg:pt-10">
          <section className="mx-auto max-w-4xl">
            <div className="mb-8 text-center">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[.2em] text-[var(--rz-orange)]">REZLEE · AI shopping workspace</p>
              <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-5xl">What are you trying to make happen?</h1>
              <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-[var(--rz-muted)]">Describe the outcome, not just the product. Discover options, compare trade-offs, and build a setup from one connected catalog.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {CATEGORIES.map(category => <button key={category.label} onClick={() => send(category.prompt)} disabled={busy} className="min-h-10 rounded-full border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 text-xs font-medium transition hover:border-[var(--rz-orange)] hover:text-[var(--rz-orange)] disabled:opacity-50">{category.label}</button>)}
              </div>
            </div>

            <div aria-live="polite" className="space-y-5">
              {messages.map(message => (
                <article key={message.id} className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                  {message.role === "assistant" && <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--rz-green)] text-sm font-bold text-white">R</div>}
                  <div className={`min-w-0 max-w-[min(100%,48rem)] rounded-2xl p-4 sm:p-5 ${message.role === "user" ? "bg-[var(--rz-green)] text-white" : "border border-[var(--rz-border)] bg-[var(--rz-surface)]"}`}>
                    {message.role === "user" && <p className="mb-1 text-xs opacity-70">You</p>}
                    {message.offline && <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--rz-orange)]">Offline suggestions · AI unavailable</p>}{message.text && <p className={`text-sm leading-6 ${message.errorBlock ? "text-red-700" : ""}`}>{message.text}</p>}
                    {message.projectTitle && <div className="mb-2 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"><p className="text-xs font-semibold uppercase tracking-wide text-[var(--rz-orange)]">Shopping project</p><p className="mt-1 font-semibold">{message.projectTitle}</p>{message.budgetCents !== undefined && <p className="mt-1 text-xs text-[var(--rz-muted)]">Target budget: {money(message.budgetCents)}</p>}</div>}
                    {message.productIds && message.productIds.length > 0 && <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{message.productIds.map(id => {
                      const product = byId.get(id)
                      if (!product) return null
                      return <div key={id} className="overflow-hidden rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)]">
                        <button onClick={() => handleView(id)} className="block w-full text-left"><Photo src={product.imageUrl} alt={product.name} className="aspect-[4/3] w-full" /><div className="p-3"><p className="text-xs text-[var(--rz-muted)]">{product.category} · {product.brand}</p><p className="mt-1 font-medium leading-snug">{product.name}</p><p className="mt-1 text-sm font-semibold">{money(product.priceCents)}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.stock > 0 ? `${product.stock} in stock` : "Currently out of stock"}</p>{contextBudgetCents !== undefined && product.priceCents > contextBudgetCents && <p className="mt-2 inline-flex rounded-full bg-orange-100 px-2 py-1 text-[11px] font-medium text-orange-900">Over your stated budget</p>}{message.reasons?.[id] && <p className="mt-2 line-clamp-2 text-xs text-[var(--rz-muted)]">{message.reasons[id]}</p>}</div></button>
                        <div className="flex gap-2 border-t border-[var(--rz-border)] p-2"><button onClick={() => { onAddToCart(id); trackEvent({ type: "add_to_cart", productId: id }) }} disabled={product.stock < 1} className="min-h-10 flex-1 rounded-lg bg-[var(--rz-green)] text-xs font-medium text-white disabled:opacity-40">Add to cart</button><button onClick={() => handleCompare(id)} aria-pressed={selectedCompareIds.includes(id)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">{selectedCompareIds.includes(id) ? "✓ Compared" : "Compare"}</button><button onClick={() => addProject(id)} aria-pressed={assistant.projectIds.includes(id)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs" aria-label="Save to shopping project">{assistant.projectIds.includes(id) ? "✓ Saved" : "+ Save"}</button></div>
                      </div>
                    })}</div>}
                    {message.comparisonIds && message.comparisonIds.length > 1 && <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[28rem] text-left text-xs"><thead><tr className="border-b border-[var(--rz-border)] text-[var(--rz-muted)]"><th className="py-2 pr-3">Feature</th>{message.comparisonIds.map(id => <th key={id} className="py-2 pr-3">{byId.get(id)?.name ?? "Unavailable product"}</th>)}</tr></thead><tbody>{["price", "stock", "brand", "kind"].map(key => <tr key={key} className="border-b border-[var(--rz-border)]/60"><td className="py-2 pr-3 capitalize text-[var(--rz-muted)]">{key}</td>{message.comparisonIds!.map(id => { const product = byId.get(id); if (!product) return <td key={id}>—</td>; const value = key === "price" ? money(product.priceCents) : key === "stock" ? `${product.stock}` : key === "brand" ? product.brand : product.kind; return <td key={id} className="py-2 pr-3">{value}</td> })}</tr>)}</tbody></table></div>}
                    {message.role === "assistant" && message.text && <div className="mt-3 flex flex-wrap gap-2">{FOLLOW_UPS.map(suggestion => <button key={suggestion} onClick={() => send(suggestion)} disabled={busy} className="min-h-8 rounded-full border border-[var(--rz-border)] px-3 text-[11px] text-[var(--rz-muted)] disabled:opacity-40">{suggestion}</button>)}</div>}
                    {message.answers && message.answers.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{message.answers.map(answer => <button key={answer} onClick={() => send(answer)} className="min-h-9 rounded-full border border-[var(--rz-border)] px-3 py-1.5 text-xs hover:border-[var(--rz-orange)]">{answer}</button>)}</div>}
                  </div>
                  {message.role === "user" && <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--rz-orange)] text-xs font-bold text-white">You</div>}
                </article>
              ))}
              {busy && <div className="flex gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--rz-green)] text-sm font-bold text-white">R</div><div className="flex items-center gap-2 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 py-3"><span className="h-2 w-2 animate-pulse rounded-full bg-[var(--rz-orange)]"/><span className="text-xs text-[var(--rz-muted)]">Thinking and checking the catalog…</span><button onClick={stop} className="ml-2 min-h-8 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Stop</button></div></div>}
              {compareNotice && <p role="status" className="rounded-lg border border-[var(--rz-border)] px-3 py-2 text-xs text-[var(--rz-muted)]">{compareNotice}</p>}
              {error && <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800"><p>{error}</p><button onClick={() => send(retryPrompt)} className="mt-2 min-h-9 rounded-lg border border-red-300 px-3 text-xs font-semibold">Retry request</button></div>}
              <div ref={bottomRef} />
            </div>

            {messages.length <= 1 && <section className="mt-8"><p className="mb-3 text-center text-xs font-semibold uppercase tracking-[.16em] text-[var(--rz-muted)]">Try a starting point</p><div className="grid gap-2 sm:grid-cols-2">{PROMPTS.map(prompt => <button key={prompt} onClick={() => send(prompt)} disabled={busy} className="min-h-12 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 py-3 text-left text-sm transition hover:border-[var(--rz-orange)] disabled:opacity-50">{prompt} <span className="float-right text-[var(--rz-orange)]">↗</span></button>)}</div></section>}
          </section>

          {projectItems.length > 0 && <section className="mx-auto mt-10 max-w-4xl rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-muted)]">Saved shopping project</p><p className="mt-1 text-sm">{projectItems.length} products · {money(projectTotal)} · demo catalog prices</p></div><button onClick={addAllToCart} className="min-h-10 rounded-lg bg-[var(--rz-green)] px-4 text-xs font-semibold text-white">Add available items to cart</button></div><div className="mt-4 grid gap-3 sm:grid-cols-2">{projectItems.map(product => <div key={product.id} className="flex items-center gap-3 border-t border-[var(--rz-border)] pt-3"><Photo src={product.imageUrl} alt={product.name} className="h-14 w-14 rounded-lg"/><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{product.name}</p><p className="text-xs text-[var(--rz-muted)]">{money(product.priceCents)}</p></div><button onClick={() => addProject(product.id)} className="min-h-9 px-2 text-xs underline">Remove</button></div>)}</div></section>}
        </main>
        <aside className="hidden border-l border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 xl:block">
          <ContextPanel context={context} cartLines={cartLines} products={byId} cartTotalCents={cartTotalCents} compareIds={selectedCompareIds} onBudget={value => updateContext({ budgetDollars: value })} onCategories={value => updateContext({ preferredCategories: value })} onBrands={value => updateContext({ preferredBrands: value })} onRemoveViewed={id => updateContext({ viewedProductIds: context.viewedProductIds.filter(item => item !== id) })} onRemoveCompared={onCompare} onSetCartLineQuantity={onSetCartLineQuantity} onRemoveCartLine={onRemoveCartLine} onClear={clearContext} />
        </aside>
      </div>
      {historyOpen && <div className="fixed inset-0 z-40 bg-black/40 xl:hidden" onClick={() => setHistoryOpen(false)}><aside className="absolute bottom-0 left-0 top-0 w-[min(88vw,320px)] overflow-y-auto border-r border-[var(--rz-border)] bg-[var(--rz-surface)] p-4" onClick={event => event.stopPropagation()}><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Conversations</h2><button onClick={() => setHistoryOpen(false)} aria-label="Close conversations drawer" className="min-h-10 px-3">✕</button></div>{renderConversationSidebar()}</aside></div>}
      {contextOpen && <div className="fixed inset-0 z-40 bg-black/40 xl:hidden" onClick={() => setContextOpen(false)}><aside className="absolute bottom-0 right-0 top-0 w-[min(90vw,360px)] overflow-y-auto border-l border-[var(--rz-border)] bg-[var(--rz-surface)] p-4" onClick={event => event.stopPropagation()}><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Memory & Context</h2><button onClick={() => setContextOpen(false)} aria-label="Close context panel" className="min-h-10 px-3">✕</button></div><ContextPanel context={context} cartLines={cartLines} products={byId} cartTotalCents={cartTotalCents} compareIds={selectedCompareIds} onBudget={value => updateContext({ budgetDollars: value })} onCategories={value => updateContext({ preferredCategories: value })} onBrands={value => updateContext({ preferredBrands: value })} onRemoveViewed={id => updateContext({ viewedProductIds: context.viewedProductIds.filter(item => item !== id) })} onRemoveCompared={onCompare} onSetCartLineQuantity={onSetCartLineQuantity} onRemoveCartLine={onRemoveCartLine} onClear={clearContext} /></aside></div>}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--rz-border)] bg-[var(--rz-surface)]/95 px-3 pb-2 pt-3 backdrop-blur sm:px-5">
        <form onSubmit={event => { event.preventDefault(); void send() }} className="mx-auto flex max-w-4xl items-center gap-2 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-2 shadow-lg shadow-black/5">
          <input ref={fileInputRef} type="file" className="hidden" onChange={event => setAttachmentName(event.target.files?.[0]?.name ?? "")} aria-label="Choose a file attachment" />
          <button type="button" onClick={() => fileInputRef.current?.click()} className="grid min-h-10 min-w-10 place-items-center rounded-full border border-[var(--rz-border)] text-lg" aria-label="Attach a file">＋</button>
          <input value={input} onChange={event => setInput(event.target.value)} placeholder="Describe your goal, budget, or product…" className="min-h-11 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none" disabled={busy}/>
          <button type="submit" disabled={busy || !input.trim()} className="min-h-10 rounded-xl bg-[var(--rz-orange)] px-4 text-sm font-semibold text-white disabled:opacity-40">Send</button>
        </form>
        {attachmentName && <p className="mx-auto mt-1 max-w-4xl px-2 text-xs text-[var(--rz-muted)]">Attached locally: {attachmentName}. File contents are not sent to the demo adapter. <button onClick={() => setAttachmentName("")} className="underline">Remove</button></p>}
        <p className="pt-2 text-center text-xs text-[var(--rz-muted)]">Catalog-backed suggestions · conversations and context are stored in this browser only · checkout is not connected</p>
      </div>
    </div>
  )
}
