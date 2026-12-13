"use client"

import { useEffect, useRef, useState } from "react"
import { usePersistedState } from "./hooks/usePersistedState"
import { isTheme, isStringArray } from "./data/persistence"
import Storefront from "./components/store/Storefront"
import Workspace from "./components/owner/Workspace"
import { Modal, Drawer, Button, EmptyState, Photo, Wordmark } from "./components/shared/UI"
import AIChat from "./components/store/AIChat"
import { applyCartQuote, CartOperationGate, clearCheckoutFeedback } from "./data/cart"
import { buildCompareShareUrl } from "./data/compare-share"
import { toggleCompareIds } from "./data/compare"
import { defaultRules, money } from "./data/api"
import { getProducts, getBundleQuote, getCartTotal, getCatalogSource, saveProduct, fetchRules, saveRulesRemote } from "./data/api"
import type { CartLine, MerchantProduct, Proposal, Rules, Run } from "./types"

function isBoolean(value: unknown): value is boolean { return typeof value === "boolean" }

function isCartLines(value: unknown): value is CartLine[] {
  return Array.isArray(value) && value.every(line =>
    typeof line === "object" && line !== null &&
    typeof (line as CartLine).productId === "string" && (line as CartLine).productId.length > 0 &&
    Number.isInteger((line as CartLine).qty) && (line as CartLine).qty > 0 &&
    Number.isInteger((line as CartLine).unitPriceCents) && (line as CartLine).unitPriceCents >= 0)
}

export default function RezaleeApp() {
  const [merchant, setMerchant] = useState(false)
  const [aiMode, setAiMode] = usePersistedState<boolean>("aiMode", false, isBoolean)
  const [initialAiMessage, setInitialAiMessage] = useState("")
  const [initialAiProductId, setInitialAiProductId] = useState("")
  const [theme, setTheme] = usePersistedState<"light" | "dark" | "system">("theme", "system", isTheme)
  const [systemDark, setSystemDark] = useState(false)
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const update = () => setSystemDark(media.matches)
    update(); media.addEventListener?.("change", update)
    return () => media.removeEventListener?.("change", update)
  }, [])
  const darkTheme = theme === "dark" || (theme === "system" && systemDark)
  const setThemeMode = (mode: "light" | "dark" | "system") => setTheme(mode)
  const [gate, setGate] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [cart, setCart] = usePersistedState<CartLine[]>("cart", [], isCartLines)
  const cartRef = useRef(cart)
  useEffect(() => { cartRef.current = cart }, [cart])
  const pendingCartOperations = useRef(new CartOperationGate())
  const pendingCartCount = useRef(0)
  const [cartPending, setCartPending] = useState(false)
  const [checkoutPending, setCheckoutPending] = useState(false)
  const [checkoutError, setCheckoutError] = useState("")
  const [checkoutMessage, setCheckoutMessage] = useState("")
  const checkoutKeyRef = useRef<string | null>(null)
  const invalidateCheckoutFeedback = () => { const reset = clearCheckoutFeedback(); checkoutKeyRef.current = reset.idempotencyKey; setCheckoutMessage(reset.message); setCheckoutError(reset.error) }
  const [compareIds, setCompareIds] = usePersistedState<string[]>("compare", [], isStringArray)
  const [cartTotal, setCartTotal] = useState(0)
  useEffect(() => { let active = true; getCartTotal(cart).then(total => { if (active) setCartTotal(total) }); return () => { active = false } }, [cart])
  const [products, setProducts] = useState<MerchantProduct[]>([])
  useEffect(() => {
    if (!products.length) return
    const productsById = new Map<string, MerchantProduct>(products.map(product => [product.id, product] as const))
    setCompareIds(current => current.filter(id => productsById.has(id)).slice(0, 4))
    const next = cartRef.current.filter(line => productsById.has(line.productId))
    if (next.length !== cartRef.current.length) {
      cartRef.current = next
      const reset = clearCheckoutFeedback()
      checkoutKeyRef.current = reset.idempotencyKey
      setCheckoutMessage(reset.message)
      setCheckoutError(reset.error)
      setCart(next)
    }
  }, [products, setCompareIds, setCart])
  const toggleCompare = (id: string) => {
    const product = products.find(item => item.id === id)
    if (!product) return
    setCompareIds(current => toggleCompareIds(current, id, 4))
  }
  const [catalogState, setCatalogState] = useState<"loading" | "ready" | "error">("loading"); const [catalogSource, setCatalogSource] = useState<"api" | "local">("local")
  const loadCatalog = () => {
    setCatalogState("loading")
    getProducts().then(result => { setProducts(result); setCatalogSource(getCatalogSource()); setCatalogState(result.length ? "ready" : "error") }).catch(() => setCatalogState("error"))
  }
  useEffect(() => {
    let active = true
    getProducts().then(result => { if (!active) return; setProducts(result); setCatalogSource(getCatalogSource()); setCatalogState(result.length ? "ready" : "error") }).catch(() => { if (active) setCatalogState("error") })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (!products.length || typeof window === "undefined") return
    const raw = new URLSearchParams(window.location.search).get("compare")
    if (!raw) return
    const known = new Set(products.map(product => product.id))
    const ids = [...new Set(raw.split(",").filter(id => known.has(id)))].slice(0, 4)
    if (ids.length < 2) return
    const firstKind = products.find(product => product.id === ids[0])?.kind
    const compatibleIds = ids.filter(id => products.find(product => product.id === id)?.kind === firstKind)
    if (compatibleIds.length < 2) return
    setCompareIds(compatibleIds)
    setAiMode(false)
  }, [products, setAiMode, setCompareIds])
  const [runs, setRuns] = useState<Run[]>([])
  const [rules, setRules] = useState<Rules>(defaultRules)
  const [notice, setNotice] = useState("")
  const decisions = useRef(new Set<string>())
  const add = (id: string) => addBundle({ items: [{ productId: id, qty: 1 }], discountPct: 0, explanation: "" })
  const addBundle = async (proposal: Proposal) => {
    const operationKey = proposal.items.map(item => `${item.productId}:${item.qty}`).sort().join("|")
    if (!pendingCartOperations.current.begin(operationKey)) return false
    pendingCartCount.current += 1
    setCartPending(true)
    try {
      const quote = await getBundleQuote(proposal, products, undefined, proposal.items.length > 1 ? "bundle" : "cart")
      const applied = applyCartQuote(cartRef.current, quote)
      setNotice(applied.ok ? "" : applied.reason === "policy_blocked" ? "Seller rules could not validate this quote. Your bag was not changed." : "Some requested quantities exceed current catalog stock. Your bag was not changed.")
      if (applied.ok) {
        checkoutKeyRef.current = null
        setCheckoutError("")
        setCheckoutMessage("")
        cartRef.current = applied.lines
        setCart(applied.lines)
      }
      setCartOpen(true)
      return applied.ok
    } finally {
      pendingCartOperations.current.finish(operationKey)
      pendingCartCount.current = Math.max(0, pendingCartCount.current - 1)
      setCartPending(pendingCartCount.current > 0)
    }
  }
  const checkout = async () => {
    if (checkoutPending || cartPending || cart.length === 0) return
    setCheckoutPending(true)
    setCheckoutError("")
    setCheckoutMessage("")
    checkoutKeyRef.current ??= window.crypto.randomUUID()
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", "Idempotency-Key": checkoutKeyRef.current },
        body: JSON.stringify({
          items: cart.map(line => ({ productId: line.productId, qty: line.qty })),
          purpose: cart.length > 1 ? "bundle" : "cart",
        }),
      })
      const payload: unknown = await response.json().catch(() => null)
      if (!response.ok || typeof payload !== "object" || payload === null || !("orderId" in payload) || typeof payload.orderId !== "string") {
        const message = typeof payload === "object" && payload !== null && "message" in payload && typeof payload.message === "string"
          ? payload.message
          : "The simulated order could not be created. Your cart has been kept; retry after checking stock and connection."
        throw new Error(message)
      }
      const result = payload as { orderId: string; totalCents: number; discountPct: number; replay?: boolean }
      cartRef.current = []
      setCart([])
      checkoutKeyRef.current = null
      setCheckoutMessage(`Simulated order ${result.orderId} recorded · ${money(result.totalCents)} · seller discount ${result.discountPct}% · no payment collected.`)
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : "The simulated order failed. Your cart has been kept for retry.")
    } finally {
      setCheckoutPending(false)
    }
  }

  const shareCompare = async (): Promise<boolean> => {
    if (compareIds.length < 2) return false
    const url = buildCompareShareUrl(window.location.href, compareIds)
    if (!url) return false
    try {
      await navigator.clipboard.writeText(url)
      return true
    } catch {
      return false
    }
  }

  const submit = async (request: string): Promise<void> => {
    const response = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
      body: JSON.stringify({ request }),
    })
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null)
      const message = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : `Workflow request failed (${response.status}).`
      throw new Error(message)
    }
    if (!response.body) throw new Error("The workflow stream is unavailable in this browser.")
    type ApiEvent = { step: string; status: "started" | "ok" | "failed"; at: string; data?: unknown }
    type ApiResult = { status: Run["status"]; events: ApiEvent[]; proposal: Proposal | null; evaluation: { results: Array<{ rule: string; passed: boolean; detail: string }> } | null; reply?: { message: string } }
    type StreamMessage = { type: "run"; runId: string } | { type: "event"; event: ApiEvent } | { type: "result"; result: ApiResult } | { type: "error"; error: string }
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ""
    const streamState: { runId: string; result: ApiResult | null } = { runId: "", result: null }
    const events: ApiEvent[] = []
    const consume = (line: string) => {
      if (!line.trim()) return
      const message = JSON.parse(line) as StreamMessage
      if (message.type === "run") streamState.runId = message.runId
      else if (message.type === "event") events.push(message.event)
      else if (message.type === "result") streamState.result = message.result
      else if (message.type === "error") throw new Error(message.error)
    }
    try {
      while (true) {
        const chunk = await reader.read()
        buffer += decoder.decode(chunk.value ?? new Uint8Array(), { stream: !chunk.done })
        const lines = buffer.split("\n")
        buffer = lines.pop() ?? ""
        for (const line of lines) consume(line)
        if (chunk.done) break
      }
      if (buffer.trim()) consume(buffer)
    } finally {
      reader.releaseLock()
    }
    const runId = streamState.runId
    const result = streamState.result
    if (!runId || !result) throw new Error("The workflow ended without a recorded result. Check the merchant workflow history.")
    const proposal: Proposal = result.proposal ? { ...result.proposal, id: runId, name: request, explanation: result.proposal.explanation ?? result.reply?.message ?? "Validated proposal from the workflow." } : { id: runId, name: request, items: [], discountPct: 0, explanation: result.reply?.message ?? "The workflow needs more information and did not create a proposal." }
    const next: Run = {
      id: runId,
      request,
      status: result.status,
      createdAt: events[0]?.at ?? new Date().toISOString(),
      proposal,
      checks: result.evaluation?.results.map(check => ({ rule: check.rule, passed: check.passed, detail: check.detail })) ?? [],
      events: events.map(event => ({ step: event.step, status: event.status, message: typeof event.data === "string" ? event.data : event.data === undefined ? event.step : JSON.stringify(event.data), at: event.at })),
    }
    setRuns(current => [next, ...current.filter(run => run.id !== runId)])
  }
  const editProduct = async (id: string, priceCents: number, stock: number): Promise<string | null> => {
    let message = `${id}: price ${money(priceCents)}, stock ${stock}. Shared storefront updated (in memory only).`
    if (getCatalogSource() === "api") {
      const saved = await saveProduct(id, priceCents, stock)
      if (saved.ok === false) return saved.error
      message = `${id}: price ${money(priceCents)}, stock ${stock}. Saved to the database.`
    }
    setProducts(ps => ps.map(p => p.id === id ? { ...p, priceCents, stock } : p))
    const now = new Date().toISOString()
    setRuns(rs => rs.map((r, i) => i ? r : { ...r, events: [...r.events, { step: "Catalog updated", status: "ok", message, at: now }] }))
    return null
  }
  if (catalogState !== "ready") return <div data-theme={darkTheme ? "dark" : "light"} className="min-h-screen bg-[var(--rz-bg)] px-5 py-10 text-[var(--rz-text)]"><div className="mx-auto max-w-[1180px]"><div className="mb-10 flex items-center justify-between"><Wordmark />{catalogState === "loading" ? <span className="text-xs text-[var(--rz-muted)]">Loading catalog…</span> : <button onClick={loadCatalog} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Retry catalog load</button>}</div>{catalogState === "loading" ? <><div className="rz-sunset-hero mb-8 h-52 animate-pulse rounded-3xl"/><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4"><div className="mb-4 aspect-[4/3] animate-pulse rounded-xl bg-[var(--rz-soft)]"/><div className="h-4 w-3/4 animate-pulse rounded bg-[var(--rz-soft)]"/><div className="mt-3 h-3 w-1/2 animate-pulse rounded bg-[var(--rz-soft)]"/><div className="mt-6 h-10 animate-pulse rounded-lg bg-[var(--rz-soft)]"/></div>)}</div></> : <div role="alert" className="mx-auto max-w-md rounded-2xl border border-[var(--rz-danger)] bg-[var(--rz-danger-soft)] p-6 text-center"><h1 className="text-xl font-semibold">The catalog could not be loaded.</h1><p className="mt-2 text-sm text-[var(--rz-muted)]">Check the catalog API connection and retry.</p></div>}</div></div>
  if (!merchant && aiMode) return <div data-theme={darkTheme ? "dark" : "light"}><AIChat themeMode={theme} onSetTheme={setThemeMode} products={products} cartCount={cart.reduce((s,l)=>s+l.qty,0)} cartPending={cartPending} cartLines={cart.map(line => ({ productId: line.productId, qty: line.qty, unitPriceCents: line.unitPriceCents }))} initialProductId={initialAiProductId} onAddToCart={add} onAddBundle={addBundle} onCompare={toggleCompare} onOpenCompare={() => { setAiMode(false); window.setTimeout(() => window.dispatchEvent(new CustomEvent("rezalee:open-compare")), 50) }} onShareCompare={shareCompare} selectedCompareIds={compareIds} darkTheme={darkTheme} onView={id => { setAiMode(false); window.setTimeout(() => window.dispatchEvent(new CustomEvent("rezalee:open-product", { detail: id })), 50) }} onShop={() => { setInitialAiMessage(""); setInitialAiProductId(""); setAiMode(false) }} initialMessage={initialAiMessage} onInitialMessageHandled={() => { setInitialAiMessage(""); setInitialAiProductId("") }} /></div>
  return <div data-theme={darkTheme ? "dark" : "light"} className="min-h-screen overflow-x-hidden bg-[var(--rz-bg)] font-sans text-[var(--rz-text)] selection:bg-[var(--rz-orange-soft)] [&_button]:cursor-pointer [&_button:disabled]:cursor-not-allowed [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-orange-500 [&_input:focus-visible]:outline-2 [&_input:focus-visible]:outline-orange-500 [&_select:focus-visible]:outline-2 [&_select:focus-visible]:outline-orange-500 [&_textarea:focus-visible]:outline-2 [&_textarea:focus-visible]:outline-orange-500">
    {merchant ? <Workspace themeMode={theme} onSetTheme={setThemeMode} darkTheme={darkTheme} products={products} runs={runs} rules={rules} onEditProduct={editProduct} persisted={catalogSource === "api"} onSaveRules={async r => { if (getCatalogSource() === "api") { const saved = await saveRulesRemote(r); if (!saved) return false; } setRules(r); const at = new Date().toISOString(); setRuns(rs => rs.length ? rs.map((run, i) => i ? run : { ...run, events: [...run.events, { step: "Policy updated", status: "ok", message: `Minimum margin ${r.minMarginPct}%, maximum discount ${r.maxDiscountPct}%`, at }] }) : rs); return true; }} onSubmitRequest={submit} onExit={() => setMerchant(false)} /> :
      <Storefront themeMode={theme} onSetTheme={setThemeMode} products={products} cartPending={cartPending} cartCount={cart.reduce((s, l) => s + l.qty, 0)} onAddToCart={add} onOpenCart={() => { setNotice(""); setCartOpen(true) }} onSignIn={() => setGate(true)} onOpenAI={(message, productId) => { setInitialAiMessage(message?.trim() || ""); setInitialAiProductId(productId || ""); setAiMode(true) }} selectedCompareIds={compareIds} onToggleCompare={toggleCompare} />}
    {gate && <Modal title="Commerce, from the other side." onClose={() => setGate(false)}><Wordmark /><p className="my-6 leading-7 text-[var(--rz-muted)]">One catalog. One intelligence layer. Enter the Rezalee merchant workspace to review opportunities, edit products, and publish bundles back to this store.</p><p className="mb-6 rounded-xl bg-[var(--rz-orange-soft)] p-4 text-sm text-[var(--rz-orange)]">Preview access only; this is not authentication. Price, stock and rule edits are saved to the database when it is connected; everything else stays in memory.</p><Button onClick={() => { setGate(false); setMerchant(true); window.scrollTo({ top: 0 }) }}>Enter merchant workspace →</Button></Modal>}
    {notice && <div role="status" aria-live="polite" className="fixed bottom-5 right-5 z-[70] flex max-w-[min(92vw,420px)] items-center gap-4 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 py-3 text-sm text-[var(--rz-text)] shadow-xl"><span>{notice}</span><button aria-label="Dismiss notification" onClick={() => setNotice("")} className="grid min-h-9 min-w-9 place-items-center rounded-lg border border-[var(--rz-border)]">×</button></div>}
    {cartOpen && <Drawer title="Your shopping bag" onClose={() => setCartOpen(false)}>
      <p className="mb-2 text-sm text-[var(--rz-muted)]">Simulated checkout records a test transaction and reserves sample stock. No real payment or fulfilment order is created.</p><p className="mb-5 text-xs text-[var(--rz-muted)]">Cart subtotal is pre-discount. Any eligible bundle discount is recalculated by the server and shown in the final order result.</p>
      {!cart.length && <EmptyState title="Your bag is empty" description="Start with a need, and find your fit."/>}
      {cart.map((l, idx) => {
        const p = products.find(p => p.id === l.productId)
        if (!p) return <div key={idx} className="border-b border-[var(--rz-border)] py-4 text-sm text-[var(--rz-danger)]">A product in this bag is no longer in the catalog. Remove this line.</div>
        return <div key={idx} className="flex items-center justify-between gap-3 border-b border-[var(--rz-border)] py-4"><Photo src={p.imageUrl} alt={p.name} className="h-16 w-16 shrink-0 rounded-lg" /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{p.name}</p><p className="mt-1 text-sm text-[var(--rz-muted)]">{l.qty} × {money(l.unitPriceCents)}</p>{p.stock < cart.filter(i => i.productId === p.id).reduce((s, i) => s + i.qty, 0) && <p className="text-sm text-[var(--rz-danger)]">Stock changed. Remove and re-add this item.</p>}</div><button className="min-h-11 text-sm underline" disabled={checkoutPending} onClick={() => { invalidateCheckoutFeedback(); setCart(c => { const next = c.filter((_, i) => i !== idx); cartRef.current = next; return next }) }}>Remove</button></div>
      })}
      <div className="my-6 flex justify-between text-xl"><span>Total</span><strong>{money(cartTotal)}</strong></div>
      <Button disabled={!cart.length || cartPending || checkoutPending} onClick={() => void checkout()}>{checkoutPending ? "Recording simulated order…" : "Complete simulated checkout →"}</Button>{checkoutError && <p role="alert" className="mt-4 rounded-xl border border-red-300 bg-[var(--rz-danger-soft)] p-4 text-sm text-[var(--rz-danger)]">{checkoutError} Your cart remains unchanged. You can retry.</p>}{checkoutMessage && <p role="status" className="mt-4 rounded-xl bg-[var(--rz-orange-soft)] p-4 text-sm">{checkoutMessage}</p>}
    </Drawer>}
  </div>
}
