"use client"

import { OffersContext } from "./components/shared/Ribbon"
import { FlowSteps } from "./components/shared/Community"
import { ConfirmButton } from "./components/store/ShopExtras"
import { useSyncExternalStore, useCallback, useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { usePersistedState } from "./hooks/usePersistedState"
import { isTheme, isStringArray } from "./data/persistence"
import Storefront from "./components/store/Storefront"
import Workspace from "./components/owner/Workspace"
import { Modal, Drawer, Button, EmptyState, Photo, Wordmark } from "./components/shared/UI"
import AIChat from "./components/store/AIChat"
import { MissionBoard, MissionPill, MissionStarter } from "./components/mission/Mission"
import { isMission, planMission, withOwned, withPick, type Mission } from "./data/mission"
import { ShopperPanel } from "./components/mission/Shopper"
import { MySetupPanel } from "./components/store/GiftAndSetup"
import { slotOfKind } from "./data/taxonomy"
import { checkWatches, EMPTY_MEMORY, isShopperMemory, remember, watchFor, type ShopperMemory } from "./data/memory"
import { applyOffers, type Offer } from "../../core/offers"
import { applyCartQuote, blockedQuoteMessage, CartOperationGate, cartUpdateState, clearCheckoutFeedback } from "./data/cart"
import { trackEvent } from "./data/events"
import { productFallback } from "./data/productImages"
import { submitWorkflowRequest } from "@/core/run-client"
import { withOperatorToken } from "@/core/operator-auth-client"
import { buildCompareShareUrl } from "./data/compare-share"
import { toggleCompareIds } from "./data/compare"
import { defaultRules, money } from "./data/api"
import { resetCatalogCache, getProducts, getBundleQuote, getCartTotal, getCatalogSource, saveProduct, fetchRules, saveRulesRemote, deriveDynamicProductClaims } from "./data/api"
import type { CartLine, MerchantProduct, Proposal, Rules, Run } from "./types"
import { createCustomerPreviewOrder, customerOrdersRepository, returnRequestsRepository, type CustomerPreviewOrder, type LocalReturnRequest } from "./data/local-commerce"

function isCartLines(value: unknown): value is CartLine[] {
  return Array.isArray(value) && value.every(line =>
    typeof line === "object" && line !== null &&
    typeof (line as CartLine).productId === "string" && (line as CartLine).productId.length > 0 &&
    Number.isInteger((line as CartLine).qty) && (line as CartLine).qty > 0 &&
    Number.isInteger((line as CartLine).unitPriceCents) && (line as CartLine).unitPriceCents >= 0)
}

const DARK_QUERY = "(prefers-color-scheme: dark)"
function subscribeColorScheme(onChange: () => void) {
  const media = window.matchMedia(DARK_QUERY)
  media.addEventListener?.("change", onChange)
  return () => media.removeEventListener?.("change", onChange)
}

export default function RezaleeApp() {
  const pathname = usePathname()
  const router = useRouter()
  const [merchant, setMerchant] = useState(() => pathname.startsWith("/studio"))
  const [aiMode, setAiMode] = useState(() => pathname === "/ai")
  const [seenPath, setSeenPath] = useState(pathname)
  if (seenPath !== pathname) {
    setSeenPath(pathname)
    setMerchant(pathname.startsWith("/studio"))
    setAiMode(pathname === "/ai")
  }
  const [initialAiMessage, setInitialAiMessage] = useState("")
  const [initialAiProductId, setInitialAiProductId] = useState("")
  const [initialAiContext, setInitialAiContext] = useState<{ comparedIds?: string[]; scenario?: string } | undefined>(undefined)
  const [aiCartNote, setAiCartNote] = useState("")
  const [theme, setTheme] = usePersistedState<"light" | "dark" | "system">("theme", "light", isTheme)
  const systemDark = useSyncExternalStore(subscribeColorScheme, () => window.matchMedia(DARK_QUERY).matches, () => false)
  const darkTheme = theme === "dark" || (theme === "system" && systemDark)
  const setThemeMode = (mode: "light" | "dark" | "system") => setTheme(mode)
  const [gate, setGate] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [cart, setCart] = usePersistedState<CartLine[]>("cart", [], isCartLines)
  const [checkoutMessage, setCheckoutMessage] = useState("")
  const [checkoutStep, setCheckoutStep] = useState(0)
  const [checkoutName, setCheckoutName] = useState("")
  const [checkoutEmail, setCheckoutEmail] = useState("")
  const [deliveryAddress, setDeliveryAddress] = useState("")
  const [deliveryMethod, setDeliveryMethod] = useState("Standard delivery · preview only")
  const [giftOption, setGiftOption] = useState(false)
  const [giftNote, setGiftNote] = useState("")
  const [cartBudget, setCartBudget] = useState("")
  const [couponCode, setCouponCode] = useState("")
  const [couponNotice, setCouponNotice] = useState("")
  const [customerOrders, setCustomerOrders] = useState<CustomerPreviewOrder[]>(() => typeof window === "undefined" ? [] : customerOrdersRepository.list())
  const [removedLine, setRemovedLine] = useState<{ line: CartLine; index: number } | null>(null)
  const cartRef = useRef(cart)
  const updateCart = (next: CartLine[]) => {
    invalidateCheckoutFeedback()
    const state = cartUpdateState(next)
    cartRef.current = state.cart
    setCheckoutMessage(state.checkoutMessage)
    setCart(state.cart)
  }
  useEffect(() => { cartRef.current = cart }, [cart])
  const pendingCartOperations = useRef(new CartOperationGate())
  const pendingCartCount = useRef(0)
  const [cartPending, setCartPending] = useState(false)
  const [pendingIds, setPendingIds] = useState<string[]>([])
  const [checkoutPending, setCheckoutPending] = useState(false)
  const [checkoutError, setCheckoutError] = useState("")
  const checkoutKeyRef = useRef<string | null>(null)
  const invalidateCheckoutFeedback = () => { const reset = clearCheckoutFeedback(); checkoutKeyRef.current = reset.idempotencyKey; setCheckoutMessage(reset.message); setCheckoutError(reset.error); setCheckoutStep(0) }
  const [compareIds, setCompareIds] = usePersistedState<string[]>("compare", [], isStringArray)
  const [mission, storeMission] = usePersistedState<Mission | null>("mission", null, isMission)
  const [shopper, setShopper] = usePersistedState<ShopperMemory>("shopper", EMPTY_MEMORY, isShopperMemory)
  const [shopperOpen, setShopperOpen] = useState(false)
  const [ownedIds, setOwnedIds] = usePersistedState<string[]>("mySetup", [], isStringArray)
  // Owning a product also tells the planner to skip that type of item.
  const toggleOwned = (id: string) => {
    const owned = ownedIds.includes(id)
    setOwnedIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
    const kind = products.find(product => product.id === id)?.kind
    const slot = kind ? slotOfKind(kind)?.id : undefined
    if (slot && !owned) setShopper(current => remember(current, { own: [slot] }))
  }
  const [offers, setOffers] = useState<Offer[]>([])
  // A new plan starts from what the shopper has already told us.
  const setMission = (next: Mission | null | ((current: Mission | null) => Mission | null)) => storeMission(current => {
    const value = typeof next === "function" ? next(current) : next
    if (!value || current?.goal === value.goal) return value
    return shopper.owned.reduce<Mission>((plan, slot) => (plan.needs.some(n => n.slot === slot) ? withOwned(plan, slot) : plan), { ...value, budgetCents: value.budgetCents ?? shopper.budgetCents })
  })
  const [missionOpen, setMissionOpen] = useState(false)
  const addItems = (items: Array<{ productId: string; qty: number }>) => addBundle({ items, discountPct: 0, explanation: "" }, false)
  // qty 0 removes the line. Works on the latest cart, so several commands in a row do not overwrite each other.
  const setQty = async (productId: string, qty: number): Promise<boolean> => {
    const current = cartRef.current.filter(line => line.productId === productId).reduce((sum, line) => sum + line.qty, 0)
    if (qty > current) return addItems([{ productId, qty: qty - current }])
    const rest = cartRef.current.filter(line => line.productId !== productId)
    const kept = cartRef.current.find(line => line.productId === productId)
    updateCart(qty > 0 && kept ? [...rest, { ...kept, qty }] : rest)
    return true
  }
  const viewProduct = (id: string) => {
    setMissionOpen(false)
    setAiMode(false)
    router.push(`/product/${encodeURIComponent(id)}`)
    window.setTimeout(() => window.dispatchEvent(new CustomEvent("rezalee:open-product", { detail: id })), 250)
  }
  const [cartTotal, setCartTotal] = useState(0)
  useEffect(() => { let active = true; getCartTotal(cart).then(total => { if (active) setCartTotal(total) }); return () => { active = false } }, [cart])
  const [products, setProducts] = useState<MerchantProduct[]>([])
  const alerts = checkWatches(shopper, products)
  const ownSlot = (slot: string) => setShopper(current => remember(current, { own: [slot] }))
  const planTotal = (() => {
    if (!mission) return undefined
    const lines = planMission(mission, products, shopper).lines.map(l => ({ productId: l.product.id, qty: l.qty }))
    if (!lines.length) return undefined
    const price = (id: string) => products.find(p => p.id === id)?.priceCents
    return lines.reduce((sum, l) => sum + (price(l.productId) ?? 0) * l.qty, 0) - applyOffers(lines, offers, price).savedCents
  })()
  const offerSavings = applyOffers(cart, offers, id => products.find(p => p.id === id)?.priceCents)

  useEffect(() => {
    if (merchant) return
    let active = true
    fetch("/api/offers").then(r => (r.ok ? r.json() : [])).then(list => { if (active && Array.isArray(list)) setOffers(list) }).catch(() => undefined)
    return () => { active = false }
  }, [merchant, cartOpen])
  // Anonymous record of what was planned and what did not fit, for the seller's demand view.
  useEffect(() => {
    if (!mission || !products.length) return
    const timer = window.setTimeout(() => {
      const plan = planMission(mission, products, shopper)
      let sessionId = ""
      try {
        sessionId = window.localStorage.getItem("rezalee.visitor") ?? `visitor-${Math.random().toString(36).slice(2, 12)}`
        window.localStorage.setItem("rezalee.visitor", sessionId)
      } catch { sessionId = "visitor-private" }
      void fetch("/api/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "mission", sessionId, data: {
        scenario: mission.scenario,
        ...(mission.budgetCents ? { budgetCents: mission.budgetCents } : {}),
        picks: plan.lines.map(l => ({ slot: l.slot, productId: l.product.id })),
        gaps: plan.missing.map(m => ({ slot: m.slot, reason: m.reason.includes("stock") ? "stock" : "budget" })),
      } }) }).catch(() => undefined)
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [mission, products, shopper])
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
    queueMicrotask(() => { setCompareIds(compatibleIds); setAiMode(false) })
  }, [products, setAiMode, setCompareIds])
  const [published, setPublished] = useState<Proposal[]>([])
  const loadPublished = useCallback(() => {
    fetch("/api/bundles", { cache: "no-store" })
      .then(response => response.ok ? response.json() : [])
      .then((payload: unknown) => { if (Array.isArray(payload)) setPublished(payload as Proposal[]) })
      .catch(() => {})
  }, [])
  useEffect(() => { loadPublished() }, [loadPublished])
  const bundles = published
  const cartSuggestions = [...new Set(cart.flatMap(line => products.find(product => product.id === line.productId)?.complementaryWith ?? []))].filter(id => !cart.some(line => line.productId === id)).map(id => products.find(product => product.id === id)).filter((product): product is MerchantProduct => Boolean(product && product.stock > 0)).slice(0, 3)
  const [notice, setNotice] = useState("")
  const [operatorToken, setOperatorToken] = useState("")
  const [runs, setRuns] = useState<Run[]>([])
  const refreshRuns = useCallback(async () => {
    try {
      const response = await fetch("/api/runs", { headers: withOperatorToken({ Accept: "application/json" }, operatorToken), cache: "no-store" })
      if (!response.ok) throw new Error(`Could not load workflow queue (${response.status})`)
      const payload: unknown = await response.json()
      if (Array.isArray(payload)) setRuns(payload as Run[])
      return true
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The workflow queue could not be loaded.")
      return false
    }
  }, [operatorToken])
  const [rules, setRules] = useState<Rules>(defaultRules)
  const decisions = useRef(new Set<string>())
  const add = (id: string, openCart = true, qty = 1) => addBundle({ items: [{ productId: id, qty }], discountPct: 0, explanation: "" }, openCart)
  const addBundle = async (proposal: Proposal, openCart = true) => {
    const operationKey = proposal.items.map(item => `${item.productId}:${item.qty}`).sort().join("|")
    if (!pendingCartOperations.current.begin(operationKey)) return false
    pendingCartCount.current += 1
    setCartPending(true)
    const ids = proposal.items.map(item => item.productId)
    setPendingIds(current => [...current, ...ids])
    try {
      const quote = await getBundleQuote(proposal, products, undefined, proposal.items.length > 1 ? "bundle" : "cart")
      const applied = applyCartQuote(cartRef.current, quote)
      setNotice(applied.ok ? "" : applied.reason === "policy_blocked" ? blockedQuoteMessage(quote, products) : "Some requested quantities exceed current catalog stock. Your bag was not changed.")
      if (applied.ok) {
        trackEvent(proposal.items.length > 1 ? { type: "bundle" } : { type: "add_to_cart", productId: proposal.items[0]?.productId })
        checkoutKeyRef.current = null
        setCheckoutError("")
        updateCart(applied.lines)
      }
      if (openCart) setCartOpen(true)
      return applied.ok
    } finally {
      pendingCartOperations.current.finish(operationKey)
      pendingCartCount.current = Math.max(0, pendingCartCount.current - 1)
      setCartPending(pendingCartCount.current > 0)
      setPendingIds(current => ids.reduce((left, id) => { const at = left.indexOf(id); return at < 0 ? left : left.filter((_, i) => i !== at) }, current))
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
      const orderItems = cartRef.current.map(line => {
        const product = products.find(item => item.id === line.productId)
        return { productId: line.productId, name: product?.name ?? line.productId, qty: line.qty, unitPriceCents: line.unitPriceCents }
      })
      const previewOrder = createCustomerPreviewOrder({
        id: result.orderId,
        createdAt: new Date().toISOString(),
        totalCents: result.totalCents,
        discountPct: result.discountPct,
        items: orderItems,
        customerName: checkoutName,
        deliveryAddress,
        deliveryMethod,
        giftOption,
        giftNote: giftOption ? giftNote : "",
      })
      const nextOrders = [previewOrder, ...customerOrdersRepository.list().filter(item => item.id !== previewOrder.id)].slice(0, 30)
      customerOrdersRepository.save(nextOrders)
      setCustomerOrders(nextOrders)
      cartRef.current = []
      setCart([])
      checkoutKeyRef.current = null
      setCheckoutMessage(`Order ${result.orderId} recorded · ${money(result.totalCents)} · seller discount ${result.discountPct}%.`)
      trackEvent({ type: "checkout" })
      setCheckoutStep(4)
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

  const submit = async (request: string) => {
    await submitWorkflowRequest(request)
    const loaded = await refreshRuns()
    if (loaded) setNotice("")
  }
  const updateRun = async (id: string, proposal: Proposal) => {
    const response = await fetch(`/api/runs/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: withOperatorToken({ "Content-Type": "application/json", Accept: "application/json" }, operatorToken),
      body: JSON.stringify({ proposal: {
        items: proposal.items.map(({ productId, qty }) => ({ productId, qty })),
        discountPct: proposal.discountPct,
        explanation: proposal.explanation ?? "",
      } }),
    })
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null)
      setNotice(typeof body === "object" && body !== null && "message" in body && typeof body.message === "string" ? body.message : "The proposal could not be updated.")
      return
    }
    await refreshRuns()
  }
  const decide = async (id: string, action: "approve" | "reject" | "retry", note = "") => {
    const run = runs.find(item => item.id === id)
    if (!run || decisions.current.has(id)) return
    decisions.current.add(id)
    try {
      if (action === "retry") {
        await submit(run.request)
        return
      }
      const response = await fetch(`/api/runs/${encodeURIComponent(id)}/decision`, {
        method: "POST",
        headers: withOperatorToken({ "Content-Type": "application/json", Accept: "application/json" }, operatorToken),
        body: JSON.stringify({ decision: action, note }),
      })
      const body: unknown = await response.json().catch(() => null)
      if (!response.ok) {
        const message = typeof body === "object" && body !== null && "message" in body && typeof body.message === "string" ? body.message : `Decision failed (${response.status}).`
        throw new Error(message)
      }
      loadPublished()
      const loaded = await refreshRuns()
      if (loaded) setNotice("")
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The workflow action could not be saved.")
    } finally {
      decisions.current.delete(id)
    }
  }
  useEffect(() => {
    if (catalogSource !== "api") return
    fetchRules().then(r => { if (r) setRules(prev => ({ ...prev, ...r })) })
  }, [catalogSource])
  // Returns an error message, or null on success. With the database connected the change is saved first.
  const editProduct = async (id: string, priceCents: number, stock: number): Promise<string | null> => {
    if (getCatalogSource() === "api") {
      const saved = await saveProduct(id, priceCents, stock)
      if (saved.ok === false) return saved.error
    }
    setProducts(ps => ps.map(p => p.id === id ? deriveDynamicProductClaims({ ...p, priceCents, stock }) : p))
    return null
  }
  const reorder = async (order: CustomerPreviewOrder) => {
    const proposal: Proposal = { items: order.items.map(item => ({ productId: item.productId, qty: item.qty })), discountPct: 0, explanation: `Reorder from preview order ${order.id}` }
    return addBundle(proposal)
  }
  const requestReturn = (order: CustomerPreviewOrder, productIds: string[], reason: string) => {
    const record: LocalReturnRequest = { id: `return-${Date.now()}`, orderId: order.id, productIds, reason, status: "requested", createdAt: new Date().toISOString(), isSynthetic: false }
    returnRequestsRepository.save([...returnRequestsRepository.list(), record])
    setNotice("Return request saved locally. No refund, carrier booking or seller notification was triggered.")
  }
  const shareCart = async () => {
    if (!cart.length) return false
    const encoded = cart.map(line => `${encodeURIComponent(line.productId)}:${line.qty}`).join(",")
    const url = `${window.location.origin}/shop?cart=${encoded}`
    try { await navigator.clipboard.writeText(url); setNotice("Shareable cart link copied. Anyone opening it will need a fresh server quote."); return true }
    catch { setNotice("Could not copy the cart link. Check clipboard permissions."); return false }
  }
  const importSharedCart = useRef(false)
  const updateCartRef = useRef(updateCart)
  useEffect(() => { updateCartRef.current = updateCart })
  useEffect(() => {
    if (!products.length || importSharedCart.current || typeof window === "undefined") return
    const raw = new URLSearchParams(window.location.search).get("cart")
    if (!raw) return
    importSharedCart.current = true
    if (cartRef.current.length) { queueMicrotask(() => setNotice("A shared cart link was detected. Empty your current bag before importing it.")); return }
    const items = raw.split(",").flatMap(part => {
      const [encodedId, qtyRaw] = part.split(":")
      let id = ""
      try { id = decodeURIComponent(encodedId) } catch { return [] }
      const qty = Number(qtyRaw)
      return id && Number.isInteger(qty) && qty > 0 && qty <= 99 && products.some(product => product.id === id) ? [{ productId: id, qty }] : []
    })
    if (!items.length) { queueMicrotask(() => setNotice("The shared cart link does not contain valid catalog products.")); return }
    const proposal: Proposal = { items, discountPct: 0, explanation: "Shared cart import" }
    getBundleQuote(proposal, products, undefined, items.length > 1 ? "bundle" : "cart").then(quote => {
      if (quote.policy.status !== "validated") { setNotice("The shared cart could not be imported because a current server quote was unavailable."); return }
      const applied = applyCartQuote([], quote)
      if (applied.ok) { updateCartRef.current(applied.lines); setCartOpen(true); setNotice("Shared cart imported after a fresh server quote.") }
      else setNotice("The shared cart could not be imported. Check stock and try again.")
    }).finally(() => { const url = new URL(window.location.href); url.searchParams.delete("cart"); window.history.replaceState(window.history.state, "", url.toString()) })
  }, [products])
  if (catalogState !== "ready") return <div data-theme={darkTheme ? "dark" : "light"} className="min-h-screen bg-[var(--rz-bg)] px-5 py-10 text-[var(--rz-text)]"><div className="mx-auto max-w-[1180px]"><div className="mb-10 flex items-center justify-between"><Wordmark />{catalogState === "loading" ? <span className="text-xs text-[var(--rz-muted)]">Loading catalog…</span> : <button onClick={loadCatalog} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Retry catalog load</button>}</div>{catalogState === "loading" ? <><div className="rz-sunset-hero mb-8 h-52 animate-pulse rounded-3xl"/><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4"><div className="mb-4 aspect-[4/3] animate-pulse rounded-xl bg-[var(--rz-soft)]"/><div className="h-4 w-3/4 animate-pulse rounded bg-[var(--rz-soft)]"/><div className="mt-3 h-3 w-1/2 animate-pulse rounded bg-[var(--rz-soft)]"/><div className="mt-6 h-10 animate-pulse rounded-lg bg-[var(--rz-soft)]"/></div>)}</div></> : <div role="alert" className="mx-auto max-w-md rounded-2xl border border-[var(--rz-danger)] bg-[var(--rz-danger-soft)] p-6 text-center"><h1 className="text-xl font-semibold">The catalog could not be loaded.</h1><p className="mt-2 text-sm text-[var(--rz-muted)]">Check the catalog API connection and retry.</p></div>}</div></div>
  return <div data-theme={darkTheme ? "dark" : "light"} className="min-h-screen overflow-x-hidden bg-[var(--rz-bg)] font-sans text-[var(--rz-text)] selection:bg-[var(--rz-orange-soft)] [&_button]:cursor-pointer [&_button:disabled]:cursor-not-allowed [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-orange-500 [&_input:focus-visible]:outline-2 [&_input:focus-visible]:outline-orange-500 [&_select:focus-visible]:outline-2 [&_select:focus-visible]:outline-orange-500 [&_textarea:focus-visible]:outline-2 [&_textarea:focus-visible]:outline-orange-500">
    {merchant ? <Workspace runs={runs} bundles={bundles} notice={notice} operatorToken={operatorToken} onOperatorTokenChange={setOperatorToken} onRefreshRuns={refreshRuns} onEditProposal={updateRun} onApprove={(id, note) => decide(id, "approve", note)} onReject={(id, note) => decide(id, "reject", note)} onRetry={id => decide(id, "retry")} themeMode={theme} onSetTheme={setThemeMode} darkTheme={darkTheme} products={products} rules={rules} onEditProduct={editProduct} persisted={catalogSource === "api"} onSaveRules={async r => { if (getCatalogSource() === "api") { const saved = await saveRulesRemote(r); if (!saved) return false; } setRules(r); return true }} onSubmitRequest={submit} onCatalogChanged={async () => { resetCatalogCache(); setProducts(await getProducts()) }} onExit={() => { setMerchant(false); router.push("/") }} /> :
      aiMode ? <div data-theme={darkTheme ? "dark" : "light"}><OffersContext.Provider value={offers}><AIChat onOwn={ownSlot} themeMode={theme} onSetTheme={setThemeMode} products={products} cartCount={cart.reduce((s,l)=>s+l.qty,0)} cartPending={cartPending} pendingIds={pendingIds} cartLines={cart.map(line => ({ productId: line.productId, qty: line.qty, unitPriceCents: line.unitPriceCents }))} initialProductId={initialAiProductId} onAddToCart={async (id, _open, qty = 1) => { const ok = await add(id, false, qty); setAiCartNote(ok ? `Added ${qty} × ${products.find(p => p.id === id)?.name ?? "item"} to your bag.` : "This item could not be added. Check price and availability."); return ok }} onSetQty={setQty} onAddItems={addItems} onClearCart={() => updateCart([])} mission={mission} onMission={setMission} shopper={shopper} ownedIds={ownedIds} onRemember={patch => setShopper(current => remember(current, patch))} onOpenMemory={() => setShopperOpen(true)} offers={offers} onAddBundle={async proposal => { const ok = await addBundle(proposal, false); setAiCartNote(ok ? "Bundle added to your bag." : "The bundle could not be added. Check price and availability."); return ok }} onCompare={toggleCompare} onShareCompare={shareCompare} onOpenCart={() => { setNotice(""); setCartOpen(true) }} selectedCompareIds={compareIds} darkTheme={darkTheme} onShop={() => { setInitialAiMessage(""); setInitialAiProductId(""); setInitialAiContext(undefined); setAiMode(false); router.push("/") }} initialMessage={initialAiMessage} initialContext={initialAiContext} onInitialMessageHandled={() => { setInitialAiMessage(""); setInitialAiProductId(""); setInitialAiContext(undefined) }} /></OffersContext.Provider>{aiCartNote && <div role="status" aria-live="polite" className="fixed right-4 top-20 z-[70] flex max-w-[min(92vw,380px)] items-center gap-3 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 py-3 text-sm text-[var(--rz-text)] shadow-xl"><span>{aiCartNote}</span><button onClick={() => { setAiCartNote(""); setAiMode(false); router.push("/"); setCartOpen(true) }} className="min-h-9 font-semibold text-[var(--rz-orange)] underline">View bag</button><button aria-label="Dismiss" onClick={() => setAiCartNote("")} className="min-h-9 min-w-9">×</button></div>}</div> :
      <OffersContext.Provider value={offers}><Storefront offers={offers} ownedIds={ownedIds} onToggleOwned={toggleOwned} plan={{ mission, setMission, taste: shopper, owned: shopper.owned ?? [], own: ownSlot }} cartIds={cart.map(line => line.productId)} missionPanel={mission
        ? <div className="mb-8"><MissionBoard onOwn={ownSlot} taste={shopper} offers={offers} mission={mission} products={products} onChange={setMission} onAdd={addItems} onView={viewProduct} busy={cartPending} /></div>
        : <MissionStarter products={products} onChange={setMission} />} watchedIds={shopper.watches.map(w => w.productId)} onToggleWatch={id => { const product = products.find(p => p.id === id); if (product) setShopper(current => remember(current, current.watches.some(w => w.productId === id) ? { unwatch: [id] } : { watch: [watchFor(product)] })) }} onUseInPlan={id => { setMission(current => current ? withPick(current, id, products) : withPick({ goal: "My setup", scenario: "custom", style: "balanced", needs: [], owned: [], picks: {} }, id, products)); setMissionOpen(true) }} bundles={bundles} rules={rules} onAddBundle={addBundle} themeMode={theme} onSetTheme={setThemeMode} products={products} cartPending={cartPending} cartCount={cart.reduce((s, l) => s + l.qty, 0)} onAddToCart={add} onOpenCart={() => { setNotice(""); setCartOpen(true) }} onSignIn={() => setGate(true)} onOpenAI={(message, productId, context) => { setInitialAiMessage(message?.trim() || ""); setInitialAiProductId(productId || ""); setInitialAiContext(context); setAiMode(true); router.push("/ai") }} selectedCompareIds={compareIds} onToggleCompare={toggleCompare} customerOrders={customerOrders} onReorder={reorder} onRequestReturn={requestReturn} /></OffersContext.Provider>}
    {!merchant && !aiMode && pathname !== "/" && pathname !== "/bundles" && mission && !missionOpen && !cartOpen && <MissionPill taste={shopper} mission={mission} products={products} onOpen={() => setMissionOpen(true)} />}
    {missionOpen && mission && <Drawer title="Your plan" onClose={() => setMissionOpen(false)}><FlowSteps at="plan" /><MissionBoard onOwn={ownSlot} taste={shopper} offers={offers} mission={mission} products={products} onChange={next => { setMission(next); if (!next) setMissionOpen(false) }} onAdd={addItems} onView={viewProduct} busy={cartPending} /></Drawer>}
    {!merchant && !aiMode && !cartOpen && !shopperOpen && !missionOpen && <button type="button" className="rz-you" onClick={() => setShopperOpen(true)}>For you{alerts.length > 0 && <span className="rz-pill-count">{alerts.length}</span>}</button>}
    {shopperOpen && <Drawer title="For you" onClose={() => setShopperOpen(false)}><ShopperPanel onForget={() => setOwnedIds([])} gear={<MySetupPanel products={products} ownedIds={ownedIds} onToggleOwned={toggleOwned} onOpen={product => { setShopperOpen(false); viewProduct(product.id) }} />} planTotalCents={planTotal} memory={shopper} products={products} onChange={setShopper} onView={id => { setShopperOpen(false); viewProduct(id) }} /></Drawer>}
    {gate && <Modal title="Commerce, from the other side." onClose={() => setGate(false)}><Wordmark /><p className="my-6 leading-7 text-[var(--rz-muted)]">One catalog. One intelligence layer. Enter the Rezalee merchant workspace to review opportunities, edit products, and publish bundles back to this store.</p><p className="mb-6 rounded-xl bg-[var(--rz-orange-soft)] p-4 text-sm text-[var(--rz-orange)]">Preview access only; this is not authentication. Price, stock and rule edits are saved to the database when it is connected; everything else stays in memory.</p><Button onClick={() => { setGate(false); setMerchant(true); router.push("/studio"); window.scrollTo({ top: 0 }) }}>Enter merchant workspace →</Button></Modal>}
    {notice && <div role="status" aria-live="polite" className="fixed bottom-5 right-5 z-[70] flex max-w-[min(92vw,420px)] items-center gap-4 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 py-3 text-sm text-[var(--rz-text)] shadow-xl"><span>{notice}</span><button aria-label="Dismiss notification" onClick={() => setNotice("")} className="grid min-h-9 min-w-9 place-items-center rounded-lg border border-[var(--rz-border)]">×</button></div>}
    {cartOpen && <Drawer title={checkoutStep === 4 ? "Order confirmation" : "Your shopping bag"} onClose={() => setCartOpen(false)}>
      <p className="mb-3 text-xs text-[var(--rz-muted)]">Checkout is simulated. No payment, delivery booking or fulfilment order is created.</p>
      {checkoutStep > 0 && checkoutStep < 4 && <div className="mb-5 grid grid-cols-3 gap-2">{["Details", "Delivery", "Review"].map((label, index) => <div key={label} className={`rounded-lg px-2 py-2 text-center text-xs ${checkoutStep === index + 1 ? "bg-[var(--rz-orange-soft)] font-semibold text-[var(--rz-orange)]" : checkoutStep > index + 1 ? "bg-[var(--rz-green-soft)] text-[var(--rz-green)]" : "bg-[var(--rz-soft)] text-[var(--rz-muted)]"}`}>{index + 1}. {label}</div>)}</div>}
      {checkoutStep === 4 ? <section className="space-y-5"><div className="rounded-2xl bg-[var(--rz-green-soft)] p-5"><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-green)]">Recorded in preview</p><p className="mt-2 text-lg font-semibold">Your simulated order is recorded.</p><p className="mt-2 text-sm text-[var(--rz-muted)]">{checkoutMessage}</p></div><ol className="space-y-4 border-l-2 border-[var(--rz-border)] pl-5 text-sm"><li><strong>Request recorded</strong><p className="mt-1 text-xs text-[var(--rz-muted)]">A local test order ID was returned.</p></li><li><strong>Seller processing</strong><p className="mt-1 text-xs text-[var(--rz-muted)]">Not connected in this preview.</p></li><li><strong>Delivery</strong><p className="mt-1 text-xs text-[var(--rz-muted)]">No carrier or delivery booking has been created.</p></li></ol><Button block onClick={() => { setCartOpen(false); setCheckoutStep(0) }}>Continue shopping</Button></section> : <>
        {checkoutStep === 0 && <>
          <FlowSteps at="cart" />
          <p className="mb-5 text-xs text-[var(--rz-muted)]">Cart prices are current catalog prices. The final total and any seller discount are recalculated by the server.</p>
          {cart.length > 0 && <button type="button" onClick={() => { setCartOpen(false); setInitialAiProductId(""); setInitialAiContext(undefined); setInitialAiMessage("Review my cart"); setAiMode(true); router.push("/ai") }} className="mb-4 min-h-11 w-full rounded-xl border border-[var(--rz-orange)] px-3 text-sm font-semibold text-[var(--rz-orange)] transition-transform hover:-translate-y-0.5">✦ Ask AI about this cart</button>}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">{cart.length > 0 && <ConfirmButton label="Empty bag" confirmLabel="Click again to empty" onConfirm={() => updateCart([])} />}<button onClick={() => void shareCart()} disabled={!cart.length} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Share cart link</button><label className="flex items-center gap-2 text-xs text-[var(--rz-muted)]">My budget · USD<input aria-label="Shopping budget" type="number" min="1" value={cartBudget} onChange={event => setCartBudget(event.target.value)} placeholder="Optional" className="min-h-10 w-28 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2"/></label></div>
          {cartBudget && Number(cartBudget) > 0 && <div className="mb-4 rounded-xl bg-[var(--rz-soft)] p-3"><div className="flex justify-between gap-2 text-xs"><span>Budget used</span><strong>{Math.min(100, Math.round(cartTotal / (Number(cartBudget) * 100) * 100))}%</strong></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--rz-border)]"><div className="h-full rounded-full bg-[var(--rz-green)]" style={{ width: `${Math.min(100, cartTotal / (Number(cartBudget) * 100) * 100)}%` }}/></div><p className="mt-2 text-xs text-[var(--rz-muted)]">{cartTotal <= Number(cartBudget) * 100 ? `${money(Number(cartBudget) * 100 - cartTotal)} remaining in your personal budget.` : `${money(cartTotal - Number(cartBudget) * 100)} above your personal budget. This does not change checkout pricing.`}</p></div>}
          <div className="mb-4 rounded-xl border border-[var(--rz-border)] p-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={giftOption} onChange={event => setGiftOption(event.target.checked)}/> Gift option (preview only)</label>{giftOption && <textarea value={giftNote} onChange={event => setGiftNote(event.target.value.slice(0,240))} maxLength={240} placeholder="Gift note · 240 characters max" className="mt-3 min-h-20 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3 text-sm"/>}</div>
          <div className="mb-4 rounded-xl border border-[var(--rz-border)] p-3"><label className="block text-xs font-semibold">Promotion code<input value={couponCode} onChange={event => { setCouponCode(event.target.value); setCouponNotice("") }} placeholder="Enter a code" className="mt-2 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm font-normal"/></label><button disabled={!couponCode.trim()} onClick={() => setCouponNotice("Promotion-code validation is not supported by the checkout API yet. No discount has been applied.")} className="mt-2 min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Check code</button>{couponNotice&&<p role="status" className="mt-2 text-xs text-[var(--rz-muted)]">{couponNotice}</p>}</div>
          <p className="mb-4 text-xs text-[var(--rz-muted)]">Delivery pricing and free-delivery thresholds are not connected, so no shipping progress or fee estimate is shown.</p>
          {!cart.length && <EmptyState title="Your bag is empty" description="Start with a need, and find your fit." action={<Button onClick={() => { setCartOpen(false); router.push("/shop") ; window.dispatchEvent(new PopStateEvent("popstate")) }}>Browse products</Button>}/>}
          {cart.map((l, idx) => {
            const p = products.find(p => p.id === l.productId)
            if (!p) return <div key={idx} className="border-b border-[var(--rz-border)] py-4 text-sm text-[var(--rz-danger)]">A product in this bag is no longer in the catalog. Remove this line.</div>
            return <div key={`${l.productId}-${idx}`} className="flex items-center justify-between gap-3 border-b border-[var(--rz-border)] py-4"><Photo src={p.imageUrl} alt={p.name} fallbackSrc={productFallback(p.category)} className="h-16 w-16 shrink-0 rounded-lg"/><div className="min-w-0 flex-1"><p className="text-sm font-medium">{p.name}</p><p className="mt-1 text-sm text-[var(--rz-muted)]">{l.qty} × {money(l.unitPriceCents)}</p>{p.stock < cart.filter(i => i.productId === p.id).reduce((sum, i) => sum + i.qty, 0) && <p className="text-xs text-[var(--rz-danger)]">Catalog stock changed. Remove and re-add this item.</p>}</div><button className="min-h-11 text-sm underline" disabled={checkoutPending} onClick={() => { checkoutKeyRef.current = null; setRemovedLine({ line: l, index: idx }); updateCart(cart.filter((_, i) => i !== idx)) }}>Remove</button></div>
          })}
          {removedLine && <div role="status" className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-[var(--rz-soft)] p-3 text-xs"><span>Item removed from your bag.</span><button className="font-semibold text-[var(--rz-orange)] underline" onClick={() => { const next = [...cartRef.current]; next.splice(Math.min(removedLine.index, next.length), 0, removedLine.line); updateCart(next); setRemovedLine(null) }}>Undo</button></div>}
          {cartSuggestions.length > 0 && <section className="mt-5 rounded-xl border border-[var(--rz-border)] p-3"><h3 className="text-sm font-semibold">Complete your setup</h3><p className="mt-1 text-[10px] text-[var(--rz-muted)]">Catalog-listed complementary products; not based on co-purchase claims.</p><div className="mt-3 space-y-2">{cartSuggestions.map(product => <div key={product.id} className="flex items-center gap-2"><Photo src={product.imageUrl} alt={product.name} fallbackSrc={productFallback(product.category)} className="h-10 w-10 rounded-md"/><span className="min-w-0 flex-1 text-xs">{product.name}<span className="block text-[var(--rz-muted)]">{money(product.priceCents)}</span></span><button onClick={() => add(product.id)} disabled={cartPending || checkoutPending} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Add</button></div>)}</div></section>}
          <div className="my-6 flex justify-between text-xl"><span>Subtotal</span><strong>{money(cartTotal)}</strong></div>
          {offerSavings.savedCents > 0 && <p className="rz-offer !mx-0 mb-4">Store offer: {offerSavings.applied.map(a => a.name).join(", ")}. You save {money(offerSavings.savedCents)} and pay {money(cartTotal - offerSavings.savedCents)}.</p>}
          <Button block disabled={!cart.length || cartPending || checkoutPending} onClick={() => setCheckoutStep(1)}>Continue to details →</Button>
        </>}
        {checkoutStep === 1 && <form onSubmit={event => { event.preventDefault(); setCheckoutStep(2) }} className="space-y-4"><h3 className="text-lg font-semibold">Contact details</h3><label className="block text-sm">Name<input required value={checkoutName} onChange={event => setCheckoutName(event.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm" placeholder="Your name"/></label><label className="block text-sm">Email<input required type="email" value={checkoutEmail} onChange={event => setCheckoutEmail(event.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm" placeholder="you@example.com"/></label><div className="flex gap-2"><button type="button" onClick={() => setCheckoutStep(0)} className="min-h-11 flex-1 rounded-lg border border-[var(--rz-border)]">Back</button><Button type="submit" block>Continue to delivery →</Button></div></form>}
        {checkoutStep === 2 && <form onSubmit={event => { event.preventDefault(); setCheckoutStep(3) }} className="space-y-4"><h3 className="text-lg font-semibold">Delivery preferences</h3><label className="block text-sm">Delivery address<input required value={deliveryAddress} onChange={event => setDeliveryAddress(event.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm" placeholder="Address for this preview"/></label><label className="block text-sm">Delivery option<select value={deliveryMethod} onChange={event => setDeliveryMethod(event.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"><option>Standard delivery · preview only</option><option>Express delivery · preview only</option><option>Store pickup · preview only</option></select></label><div className="flex gap-2"><button type="button" onClick={() => setCheckoutStep(1)} className="min-h-11 flex-1 rounded-lg border border-[var(--rz-border)]">Back</button><Button type="submit" block>Review order →</Button></div></form>}
        {checkoutStep === 3 && <section className="space-y-4"><h3 className="text-lg font-semibold">Review your simulated order</h3><div className="rounded-xl bg-[var(--rz-bg)] p-4 text-sm"><p><strong>{checkoutName}</strong> · {checkoutEmail}</p><p className="mt-2 text-xs text-[var(--rz-muted)]">{deliveryAddress}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{deliveryMethod}</p></div><div className="space-y-2">{cart.map(line => { const product = products.find(item => item.id === line.productId); return product ? <div key={line.productId} className="flex justify-between gap-3 text-sm"><span>{product.name} × {line.qty}</span><strong>{money(line.unitPriceCents * line.qty)}</strong></div> : null })}</div><div className="flex justify-between border-t border-[var(--rz-border)] pt-4 text-lg"><span>Current subtotal</span><strong>{money(cartTotal)}</strong></div><div className="flex gap-2"><button onClick={() => setCheckoutStep(2)} className="min-h-11 flex-1 rounded-lg border border-[var(--rz-border)]">Back</button><Button block disabled={!cart.length || cartPending || checkoutPending} onClick={() => void checkout()}>{checkoutPending ? "Recording…" : "Place simulated order →"}</Button></div>{checkoutError && <p role="alert" className="rounded-xl bg-[var(--rz-danger-soft)] p-3 text-sm text-[var(--rz-danger)]">{checkoutError} Your cart remains unchanged; retry is safe.</p>}</section>}
      </>}
    </Drawer>}
  </div>
}
