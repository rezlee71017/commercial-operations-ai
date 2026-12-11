"use client"

import { useEffect, useRef, useState } from "react"
import { usePersistedState } from "./hooks/usePersistedState"
import { isTheme, isStringArray } from "./data/persistence"
import Storefront from "./components/store/Storefront"
import Workspace from "./components/owner/Workspace"
import { Modal, Button, Photo, Wordmark, LottieSlot } from "./components/shared/UI"
import AIChat from "./components/store/AIChat"
import { initialRuns, defaultRules, bundle, creatorBundle, checkProposal, money } from "./data/api"
import { getProducts, getBundleQuote, getCartTotal, getCatalogSource, saveProduct, fetchRules, saveRulesRemote } from "./data/api"
import type { CartLine, MerchantProduct, Proposal, Rules, Run } from "./types"

function isCartLines(value: unknown): value is CartLine[] {
  return Array.isArray(value) && value.every(line =>
    typeof line === "object" && line !== null &&
    typeof (line as CartLine).productId === "string" && (line as CartLine).productId.length > 0 &&
    Number.isInteger((line as CartLine).qty) && (line as CartLine).qty > 0 &&
    Number.isInteger((line as CartLine).unitPriceCents) && (line as CartLine).unitPriceCents >= 0)
}

export default function RezaleeApp() {
  const [merchant, setMerchant] = useState(false)
  const [aiMode, setAiMode] = useState(false)
  const [initialAiMessage, setInitialAiMessage] = useState("")
  const [initialProductId, setInitialProductId] = useState("")
  const [theme, setTheme] = usePersistedState<"light" | "dark">("theme", "light", isTheme)
  const darkTheme = theme === "dark"
  const setDarkTheme = (update: (dark: boolean) => boolean) => setTheme(update(theme === "dark") ? "dark" : "light")
  const [gate, setGate] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [cart, setCart] = usePersistedState<CartLine[]>("cart", [], isCartLines)
  const [compareIds, setCompareIds] = usePersistedState<string[]>("compare", [], isStringArray)
  const [cartTotal, setCartTotal] = useState(0)
  useEffect(() => { let active = true; getCartTotal(cart).then(total => { if (active) setCartTotal(total) }); return () => { active = false } }, [cart])
  const [products, setProducts] = useState<MerchantProduct[]>([])
  useEffect(() => {
    if (!products.length) return
    const productsById = new Map(products.map(product => [product.id, product]))
    setCompareIds(current => {
      const valid = current.filter(id => productsById.has(id))
      const firstKind = valid.length ? productsById.get(valid[0])?.kind : undefined
      return valid.filter(id => productsById.get(id)?.kind === firstKind).slice(0, 4)
    })
    setCart(current => current.filter(line => productsById.has(line.productId)))
  }, [products, setCompareIds, setCart])
  const toggleCompare = (id: string) => {
    const product = products.find(item => item.id === id)
    if (!product) return
    setCompareIds(current => {
      if (current.includes(id)) return current.filter(item => item !== id)
      if (current.length >= 4) return current
      if (current.length && products.find(item => item.id === current[0])?.kind !== product.kind) return current
      return [...current, id]
    })
  }
  const [catalogState, setCatalogState] = useState<"loading" | "ready" | "error">("loading"); const [catalogSource, setCatalogSource] = useState<"api" | "demo">("demo")
  const loadCatalog = () => {
    setCatalogState("loading")
    getProducts().then(result => { setProducts(result); setCatalogSource(getCatalogSource()); setCatalogState(result.length ? "ready" : "error") }).catch(() => setCatalogState("error"))
  }
  useEffect(() => {
    let active = true
    getProducts().then(result => { if (!active) return; setProducts(result); setCatalogSource(getCatalogSource()); setCatalogState(result.length ? "ready" : "error") }).catch(() => { if (active) setCatalogState("error") })
    return () => { active = false }
  }, [])
  const [bundles, setBundles] = useState<Proposal[]>([bundle])
  const [runs, setRuns] = useState(initialRuns)
  const [rules, setRules] = useState<Rules>(defaultRules)
  const [notice, setNotice] = useState("")
  const decisions = useRef(new Set<string>())
  const add = (id: string) => addBundle({ items: [{ productId: id, qty: 1 }], discountPct: 0, explanation: "" })
  const setCartLineQuantity = (productId: string, unitPriceCents: number, quantity: number) => {
    const product = products.find(item => item.id === productId)
    if (!product) return
    setCart(current => {
      const otherQuantity = current.filter(line => line.productId === productId && line.unitPriceCents !== unitPriceCents).reduce((sum, line) => sum + line.qty, 0)
      const maxForLine = Math.max(0, product.stock - otherQuantity)
      const nextQuantity = Math.max(0, Math.min(maxForLine, Math.floor(quantity)))
      const exists = current.some(line => line.productId === productId && line.unitPriceCents === unitPriceCents)
      if (!exists) return current
      if (nextQuantity === 0) return current.filter(line => !(line.productId === productId && line.unitPriceCents === unitPriceCents))
      return current.map(line => line.productId === productId && line.unitPriceCents === unitPriceCents ? { ...line, qty: nextQuantity } : line)
    })
  }
  const removeCartLine = (productId: string, unitPriceCents: number) => setCart(current => current.filter(line => !(line.productId === productId && line.unitPriceCents === unitPriceCents)))
  const addBundle = async (proposal: Proposal) => {
    const quote = await getBundleQuote(proposal, products)
    const enough = quote.missingProductIds.length === 0 && quote.items.every(line => line.product.stock >= line.qty + cart.filter(existing => existing.productId === line.product.id).reduce((sum, existing) => sum + existing.qty, 0))
    setNotice(enough ? "" : "Some requested quantities exceed demo stock. Your bag was not changed.")
    if (enough) setCart(lines => {
      const next = [...lines]
      quote.items.forEach(line => {
        const idx = next.findIndex(existing => existing.productId === line.product.id && existing.unitPriceCents === line.unitPriceCents)
        if (idx >= 0) next[idx] = { ...next[idx], qty: next[idx].qty + line.qty }
        else next.push({ productId: line.product.id, qty: line.qty, unitPriceCents: line.unitPriceCents })
      })
      return next
    })
    setCartOpen(true)
    return enough
  }
  const submit = (request: string, failure: boolean) => {
    const proposal = /creator|photo|video|mic/i.test(request) ? creatorBundle : bundle
    const checks = checkProposal(proposal, rules, products)
    const now = new Date().toISOString()
    const status = failure ? "failed" : request.trim().length < 12 ? "needs_input" : checks.every(c => c.passed) ? "awaiting_approval" : "rejected_by_policy"
    const next: Run = {
      id: `RZ-${Date.now().toString().slice(-6)}`, request, proposal: { ...proposal, id: `bundle-${Date.now()}` }, checks, status, createdAt: now,
      events: [{ step: failure ? "Provider unavailable" : "Proposal prepared", status: failure ? "failed" : "ok", message: failure ? "Simulated failure; retry is available" : `${proposal.name}. Evaluated current demo stock, compatibility, and commercial policy.`, at: now }],
    }
    setRuns(r => [next, ...r])
  }
  const updateRun = (id: string, proposal: Proposal) => {
    setRuns(rs => rs.map(r => {
      if (r.id !== id || !["awaiting_approval", "rejected_by_policy"].includes(r.status)) return r
      const checks = checkProposal(proposal, rules, products)
      return { ...r, proposal, checks, status: checks.every(c => c.passed) ? "awaiting_approval" : "rejected_by_policy", events: [...r.events, { step: "Proposal edited", status: "ok", message: "Items and discount revalidated", at: new Date().toISOString() }] }
    }))
  }
  const decide = (id: string, action: "approve" | "reject" | "retry", note = "") => {
    const run = runs.find(r => r.id === id)
    if (!run || decisions.current.has(id)) return
    if (action === "retry" && !["failed", "running"].includes(run.status)) return
    if (action !== "retry" && !["awaiting_approval", "rejected_by_policy"].includes(run.status)) return
    const checks = checkProposal(run.proposal, rules, products)
    const passed = checks.every(c => c.passed)
    const status = action === "approve" ? passed ? "executed" : "rejected_by_policy" : action === "reject" ? "rejected" : passed ? "awaiting_approval" : "rejected_by_policy"
    if (status === "executed" || status === "rejected") decisions.current.add(id)
    if (status === "executed") setBundles(bs => [...bs.filter(b => b.id !== run.proposal.id), { ...run.proposal, name: run.proposal.name || run.request }])
    setRuns(rs => rs.map(r => r.id !== id ? r : { ...r, status, checks, events: [...r.events, { step: action === "approve" && passed ? "Approved and published locally" : action === "reject" ? "Rejected by operator" : "Revalidated", status: passed || action === "reject" ? "ok" : "failed", message: `${note.slice(0, 500) || "No operator note."} ${status === "executed" ? "Bundle now visible in customer Bundle Studio. No inventory sale or external execution." : ""}`, at: new Date().toISOString() }] }))
  }
  useEffect(() => {
    if (catalogSource !== "api") return
    fetchRules().then(r => { if (r) setRules(prev => ({ ...prev, ...r })) })
  }, [catalogSource])
  // Returns an error message, or null on success. With the database connected the change is saved first.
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
  if (catalogState !== "ready") return <div className="grid min-h-screen place-items-center bg-[#023530] px-5 text-[#f5f0e6]"><div className="max-w-md text-center"><Wordmark /><LottieSlot label="Catalog loading" className="mx-auto mt-5 w-56 border-white/30 text-white/70" /><p className="mt-4 text-sm">{catalogState === "loading" ? "Loading synthetic catalog…" : "The catalog could not be loaded."}</p>{catalogState === "error" && <button onClick={loadCatalog} className="mt-5 min-h-11 rounded-lg border border-white/40 px-4 text-sm">Retry catalog load</button>}<p className="mt-4 text-xs text-white/60">Synthetic demo catalog · No live inventory connection</p></div></div>
  if (!merchant && aiMode) return <div data-theme={darkTheme ? "dark" : "light"}><AIChat products={products} cartLines={cart} onSetCartLineQuantity={setCartLineQuantity} onRemoveCartLine={removeCartLine} initialProductId={initialProductId} cartCount={cart.reduce((s,l)=>s+l.qty,0)} onAddToCart={add} onCompare={toggleCompare} onOpenCompare={() => { setAiMode(false); window.setTimeout(() => window.dispatchEvent(new CustomEvent("rezalee:open-compare")), 50) }} selectedCompareIds={compareIds} onToggleTheme={() => setDarkTheme(v => !v)} darkTheme={darkTheme} onView={id => { setAiMode(false); window.setTimeout(() => window.dispatchEvent(new CustomEvent("rezalee:open-product", { detail: id })), 50) }} onShop={() => { setInitialAiMessage(""); setInitialProductId(""); setAiMode(false) }} initialMessage={initialAiMessage} onInitialMessageHandled={() => { setInitialAiMessage(""); setInitialProductId("") }} /></div>
  return <div data-theme={darkTheme ? "dark" : "light"} className="min-h-screen overflow-x-hidden bg-[var(--rz-bg)] font-sans text-[var(--rz-text)] selection:bg-orange-200 [&_button]:cursor-pointer [&_button:disabled]:cursor-not-allowed [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-orange-500 [&_input:focus-visible]:outline-2 [&_input:focus-visible]:outline-orange-500 [&_select:focus-visible]:outline-2 [&_select:focus-visible]:outline-orange-500 [&_textarea:focus-visible]:outline-2 [&_textarea:focus-visible]:outline-orange-500">
    {merchant ? <Workspace darkTheme={darkTheme} onToggleTheme={() => setDarkTheme(v => !v)} products={products} runs={runs} rules={rules} bundles={bundles} onEditProduct={editProduct} persisted={catalogSource === "api"} onEditProposal={updateRun} onSaveRules={async r => { if (getCatalogSource() === "api") { const saved = await saveRulesRemote(r); if (!saved) return false; } setRules(r); const at = new Date().toISOString(); setRuns(rs => rs.length ? rs.map((run, i) => i ? run : { ...run, events: [...run.events, { step: "Policy updated", status: "ok", message: `Minimum margin ${r.minMarginPct}%, maximum discount ${r.maxDiscountPct}%`, at }] }) : rs); return true; }} onSubmitRequest={submit} onApprove={(id, note) => decide(id, "approve", note)} onReject={(id, note) => decide(id, "reject", note)} onRetry={id => decide(id, "retry")} onExit={() => setMerchant(false)} /> :
      <Storefront products={products} bundles={bundles} rules={rules} cartCount={cart.reduce((s, l) => s + l.qty, 0)} onAddToCart={add} onAddBundle={addBundle} onOpenCart={() => { setNotice(""); setCartOpen(true) }} onSignIn={() => setGate(true)} onOpenAI={(message, productId) => { setInitialAiMessage(message?.trim() || ""); setInitialProductId(productId || ""); setAiMode(true) }} darkTheme={darkTheme} onToggleTheme={() => setDarkTheme(v=>!v)} selectedCompareIds={compareIds} onToggleCompare={toggleCompare} />}
    {process.env.NODE_ENV !== "production" && <div className="pointer-events-none fixed bottom-2 left-2 z-50 rounded-full bg-black/70 px-3 py-1 text-[11px] text-white">Catalog: {catalogSource === "api" ? "database (/api/products)" : "local demo fallback"}</div>}{gate && <Modal title="Commerce, from the other side." onClose={() => setGate(false)}><Wordmark /><p className="my-6 leading-7 text-slate-600">One catalog. One intelligence layer. Enter the REZLEE merchant workspace to review opportunities, edit products, and publish bundles back to this store.</p><p className="mb-6 rounded-xl bg-orange-50 p-4 text-sm text-orange-900">Demo access only, not authentication. Price, stock and rule edits are saved to the database when it is connected; everything else stays in memory.</p><Button onClick={() => { setGate(false); setMerchant(true); window.scrollTo({ top: 0 }) }}>Enter demo workspace →</Button></Modal>}
    {cartOpen && <Modal title="Your shopping bag" onClose={() => setCartOpen(false)}>
      <p className="mb-5 text-sm text-slate-600">Purchasing preparation only. No payment or order will be placed.</p>
      {!cart.length && <div className="py-8 text-center"><LottieSlot label="Empty shopping bag" className="mx-auto max-w-xs" /><p className="mt-4">Your bag is empty. Start with a need, and find your fit.</p></div>}
      {cart.map((l, idx) => {
        const p = products.find(p => p.id === l.productId)
        if (!p) return <div key={idx} className="border-b border-slate-200 py-4 text-sm text-red-800">A product in this bag is no longer in the catalog. Remove this line.</div>
        return <div key={idx} className="flex items-center justify-between gap-3 border-b border-slate-200 py-4"><Photo src={p.imageUrl} alt={p.name} className="h-16 w-16 shrink-0 rounded-lg" /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{p.name}</p><p className="mt-1 text-sm text-slate-600">{l.qty} × {money(l.unitPriceCents)}</p>{p.stock < cart.filter(i => i.productId === p.id).reduce((s, i) => s + i.qty, 0) && <p className="text-sm text-red-800">Stock changed. Remove and re-add this item.</p>}</div><button className="min-h-11 text-sm underline" onClick={() => setCart(c => c.filter((_, i) => i !== idx))}>Remove</button></div>
      })}
      <div className="my-6 flex justify-between text-xl"><span>Total</span><strong>{money(cartTotal)}</strong></div>
      <Button disabled={!cart.length} onClick={() => setNotice("Demo only. No payment provider, real order, or reservation is connected.")}>Prepare demo checkout →</Button>{notice && <p role="status" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">{notice}</p>}
    </Modal>}
  </div>
}
