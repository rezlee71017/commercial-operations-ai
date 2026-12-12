import { useEffect, useState } from "react"
import type { MerchantProduct, Proposal, PublicProduct, Rules } from "../../types"
import { heroImage, money, categories } from "../../data/api"
import { Badge, Button, Photo, Wordmark } from "../shared/UI"
import Icon from "../shared/Icon"
import BundleSection from "../bundle/BundleSection"
import { CompareView, ProductDetail } from "./ShoppingTools"
import { usePersistedState } from "../../hooks/usePersistedState"
import { isStorefrontState, type StorefrontState } from "../../data/persistence"
import { trackEvent } from "../../data/events"

type Props = {
  products: MerchantProduct[]
  bundles: Proposal[]
  rules: Rules
  cartCount: number
  cartPending: boolean
  onAddToCart: (id: string) => void
  onAddBundle: (proposal: Proposal) => Promise<boolean> | boolean
  onOpenCart: () => void
  onSignIn: () => void
  onOpenAI: (initialMessage?: string, productId?: string) => void
  darkTheme: boolean
  onToggleTheme: () => void
  selectedCompareIds: string[]
  onToggleCompare: (id: string) => void
}
const ADVISOR_PROMPTS = [
  "Find headphones for commuting",
  "Build a portable work setup",
  "Find a phone within my budget",
]

export function ProductCard({ product: p, onAddToCart, onCompare, onOpen, selected = false, reason, cartPending = false }: {
  product: PublicProduct
  onAddToCart: (id: string) => void
  onCompare: (id: string) => void
  onOpen: (p: PublicProduct) => void
  selected?: boolean
  reason?: boolean
  cartPending?: boolean
}) {
  return <article className={`group min-w-0 rounded-2xl border bg-white p-3 transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-200/50 motion-reduce:transform-none motion-reduce:transition-none ${selected ? "border-orange-500 ring-1 ring-orange-500" : "border-[#d8e0da]"}`}>
    <div className="relative overflow-hidden rounded-xl bg-[#eef1eb]">
      <button className="block w-full focus-visible:ring-2 focus-visible:ring-orange-600" onClick={() => { trackEvent({type:"view_product",productId:p.id}); onOpen(p) }} aria-label={`View ${p.name}`}><Photo src={p.imageUrl} alt={`${p.name} · representative ${p.kind.toLowerCase()} photography`} className="aspect-[1.23] w-full" /></button>
      <span className="absolute left-3 top-3 rounded-md bg-white px-2 py-1 text-xs font-semibold text-slate-700">{p.brand}</span>
      <button aria-label={`Add ${p.name} to bag`} disabled={!p.stock || cartPending} onClick={() => { trackEvent({type:"add_to_cart",productId:p.id}); onAddToCart(p.id) }} className="absolute bottom-3 right-3 grid min-h-11 min-w-11 place-items-center rounded-full bg-white text-[#023530] shadow-sm focus-visible:ring-2 disabled:bg-slate-200"><Icon name="plus" /></button>
    </div>
    <div className="px-1 pt-3">
      <p className="text-xs text-slate-600">{p.category} · {p.kind}</p>
      <div className="flex items-start justify-between gap-2"><button onClick={() => onOpen(p)} className="min-h-11 text-left text-base font-semibold tracking-tight">{p.name}</button><strong className="pt-3 text-sm">{money(p.priceCents)}</strong></div>
      <p className="min-h-10 text-sm leading-5 text-slate-600">{Object.values(p.specs).slice(0, 2).join(" · ")}</p>
      {reason && <div className="my-3 rounded-lg bg-[#e8eee8] p-3 text-sm text-[#023530]"><span className="font-semibold">Why it fits</span><p className="mt-1">{p.strengths[0]}</p></div>}
      <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1 text-xs"><span className={p.stock ? "text-emerald-800" : "text-slate-600"}>{p.stock ? "● In stock" : "Out of stock"}</span><button aria-pressed={selected} onClick={() => onCompare(p.id)} className={`flex min-h-11 items-center gap-2 text-xs ${selected ? "text-orange-800" : "text-slate-600"}`}><Icon name="compare" size={15} />{selected ? "Selected" : "Compare"}</button></div>
    </div>
  </article>
}
export default function Storefront({ products, bundles, rules, cartCount, cartPending, onAddToCart, onAddBundle, onOpenCart, onSignIn, onOpenAI, darkTheme, onToggleTheme, selectedCompareIds, onToggleCompare }: Props) {
  const [filters, setFilters] = usePersistedState<StorefrontState>("storefront", {
    view: "Discover", category: "All", query: "", brand: "All", maxPrice: 250, stockOnly: false,
  }, isStorefrontState)
  const { view, category, query, brand, maxPrice, stockOnly } = filters
  const updateFilters = (patch: Partial<StorefrontState>) => setFilters(current => ({ ...current, ...patch }))
  const [detail, setDetail] = useState<PublicProduct | null>(null)
  const [compareOpen, setCompareOpen] = useState(false)
  useEffect(() => {
    const openProduct = (event: Event) => {
      const id = (event as CustomEvent<string>).detail
      const product = products.find(item => item.id === id)
      if (product) setDetail(product)
    }
    const openCompare = () => setCompareOpen(true)
    window.addEventListener("rezalee:open-product", openProduct)
    window.addEventListener("rezalee:open-compare", openCompare)
    return () => {
      window.removeEventListener("rezalee:open-product", openProduct)
      window.removeEventListener("rezalee:open-compare", openCompare)
    }
  }, [products])
  const [request, setRequest] = useState("")
  const [selectionNote, setSelectionNote] = useState("")
  const selected = selectedCompareIds
  const compare = (id: string) => {
    const p = products.find(p => p.id === id)
    if (!p) { setSelectionNote("This product is no longer available in the current catalog."); return }
    if (selected.includes(id)) { onToggleCompare(id); setSelectionNote(""); return }
    if (selected.length && products.find(p => p.id === selected[0])?.kind !== p.kind) { setSelectionNote("Compare products of the same type. Clear your selection to compare another type."); return }
    if (selected.length === 4) { setSelectionNote("You can compare up to four products at a time."); return }
    setSelectionNote(""); onToggleCompare(id)
  }
  const filtered = products.filter(p => (category === "All" || p.category === category) && (brand === "All" || p.brand === brand) && `${p.name} ${p.brand} ${p.kind} ${p.category}`.toLowerCase().includes(query.toLowerCase()) && p.priceCents <= maxPrice * 100 && (!stockOnly || p.stock > 0))
  const card = (p: PublicProduct, reason = false) => <ProductCard key={p.id} product={p} selected={selected.includes(p.id)} onAddToCart={onAddToCart} onCompare={compare} onOpen={setDetail} reason={reason} cartPending={cartPending} />
  const navigate = (v: StorefrontState["view"]) => { updateFilters({ view: v }); window.scrollTo({ top: 0, behavior: "instant" }) }
  const browse = (c: string) => { updateFilters({ category: c, view: "Explore" }); window.scrollTo({ top: 0 }) }
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d8e0da] bg-[#e8eee8] px-5 py-2 text-xs text-[#31534b] md:px-12"><span>One connected platform. Smarter decisions on both sides.</span><button onClick={onSignIn} className="min-h-6 font-medium">Meet Rezalee for business ↗</button></div>
    <header className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-5 py-5 md:px-12">
      <button onClick={() => navigate("Discover")} aria-label="Rezalee home" className="min-h-11"><Wordmark /></button>
      <nav aria-label="Store" className="order-3 flex w-full gap-6 overflow-x-auto md:order-none md:w-auto">{(["Discover", "Explore", "Build a bundle"] as const).map(v => <button key={v} onClick={() => navigate(v)} className={`min-h-11 shrink-0 text-sm ${view === v ? "font-semibold text-orange-800" : "text-slate-600"}`}>{v === "Discover" && <span className="mr-1">✧</span>}{v}</button>)}</nav>
      <div className="flex items-center gap-3"><button type="button" onClick={() => onOpenAI()} className="min-h-11 rounded-lg bg-[#073b33] px-4 text-sm font-semibold text-white">AI Mode</button><button type="button" onClick={onToggleTheme} aria-pressed={darkTheme} aria-label={darkTheme ? "Switch to light mode" : "Switch to dark mode"} className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm">{darkTheme ? "☀ Light" : "☾ Dark"}</button><button aria-label="Merchant workspace" onClick={onSignIn} className="hidden min-h-11 items-center gap-2 rounded-lg border border-slate-200 px-4 text-sm lg:flex"><Icon name="grid" size={16} />Workspace ↗</button><button onClick={onOpenCart} aria-label={`Shopping bag, ${cartCount} items`} className="flex min-h-11 items-center gap-2 rounded-lg px-2"><Icon name="bag" /><span className="text-sm">{cartCount}</span></button></div>
    </header>
    <div className="border-y border-[#d8e0da] bg-white"><div className="mx-auto flex max-w-[1500px] items-center gap-7 overflow-x-auto px-5 md:px-12">{categories.map((c, i) => <button key={c} onClick={() => browse(c)} className="min-h-12 shrink-0 text-xs text-slate-600">{["◉", "↯", "⌘", "⌂", "↗", "◎", "▣"][i]} <span className="ml-1">{c}</span></button>)}</div></div>
    {view === "Discover" && <>
      <main className="mx-auto max-w-[1440px] px-5 pt-8 md:px-12 md:pt-10">
        <section className="grid gap-5 lg:grid-cols-[1.18fr_1fr]">
          <div className="relative overflow-hidden rounded-[24px] border border-[#d8e0da] bg-[#e8eee8] p-6 md:p-10">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[.13em] text-[#31534b]"><span className="h-2 w-2 rounded-full bg-[#145448]" />Your needs. Connected to the right tech.</div>
            <h1 className="mb-5 mt-7 font-display text-[45px] font-medium leading-[1.07] tracking-[-.06em] md:text-[66px]">Less searching.<br />More <span className="text-[#e85706]">knowing.</span></h1>
            <p className="max-w-md text-base leading-7 text-[#52665f]">Meet your next upgrade with clarity. Discover, compare, and connect the tech that actually fits your life.</p>
            <form onSubmit={e => { e.preventDefault(); onOpenAI(request.trim()); setRequest("") }} className="mt-8 rounded-2xl border border-[#b9cbc0] bg-white p-3 shadow-xl shadow-[#31534b]/10">
              <label htmlFor="shopping-request" className="flex items-center gap-2 px-2 text-xs font-medium text-[#31534b]"><Icon name="spark" size={16} /> Rezalee ADVISOR</label>
              <textarea id="shopping-request" aria-label="Shopping requirements" value={request} onChange={e => setRequest(e.target.value)} placeholder="Tell us what you need, not just a product name…" className="mt-2 min-h-16 w-full resize-none bg-transparent px-2 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-orange-500" />
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="px-2 text-xs text-slate-600">Your budget. Your priorities. Clear answers.</span><Button disabled={!request.trim()} className="min-w-11 px-3" aria-label="Find my match"><Icon name="arrow" size={18} /></Button></div>
            </form>
            <div className="mt-4 flex flex-wrap gap-2">{ADVISOR_PROMPTS.map((p, i) => <button key={p} onClick={() => { onOpenAI(p); setRequest("") }} className="min-h-11 rounded-lg border border-[#c7d6cd] px-3 text-xs text-[#31534b]">{["◉", "⌘", "▣"][i]} {p} ↗</button>)}</div>
          </div>
          <div className="relative isolate min-h-[410px] overflow-hidden rounded-[24px] bg-[#20252a] text-white">
            <Photo src={heroImage} alt="Over-ear headphones, representative of the Rezalee audio collection" className="absolute inset-0 -z-20 h-full w-full" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#121827] via-[#121827]/10 to-transparent" />
            <div className="absolute left-6 right-6 top-6 flex justify-between"><span className="rounded-full border border-white/40 bg-black/40 px-3 py-2 text-xs backdrop-blur-md">THE FOCUS EDIT</span><span className="grid h-10 w-10 place-items-center rounded-full bg-white/90 text-black"><Icon name="spark" size={20} /></span></div>
            <div className="absolute bottom-7 left-7 right-7"><p className="mb-2 text-xs tracking-[.18em]">TUNE IN. TUNE EVERYTHING ELSE OUT.</p><h2 className="font-display text-4xl leading-tight tracking-tight">Find your focus.<br />Keep your world.</h2><div className="mt-5 flex items-center justify-between gap-3"><span className="text-sm text-white">Headphones chosen around your priorities.</span><button onClick={() => browse(categories[0])} aria-label="Explore audio" className="grid min-h-11 min-w-11 place-items-center rounded-full bg-white text-black"><Icon name="arrow" /></button></div></div>
          </div>
        </section>
        <div className="my-7 grid grid-cols-2 gap-4 border-b border-slate-200 pb-7 md:grid-cols-4">{[
          ["compare", "Compare what matters", "Real differences. Clear trade-offs."],
          ["shield", "Check before you connect", "Compatibility, not assumptions."],
          ["inventory", "Better together", "Build a setup, not just a basket."],
          ["spark", "Intelligence with evidence", "Demo specs. Transparent reasoning."],
        ].map(([icon, title, text]) => <div key={title} className="flex gap-3"><span className="mt-1 text-[#e85706]"><Icon name={icon as "compare"} size={21} /></span><div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-600">{text}</p></div></div>)}</div>
        <section className="pb-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="mb-2 text-xs font-medium uppercase tracking-[.17em] text-[#31534b]">Explore with intention</p><h2 className="font-display text-3xl font-medium tracking-tight">Your world. Better connected.</h2></div><button onClick={() => navigate("Explore")} className="flex min-h-11 items-center gap-2 text-sm">Explore all categories <Icon name="arrow" size={17} /></button></div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">{categories.map((c, i) => {
            const p = products.find(p => p.category === c)
            return <button key={c} onClick={() => browse(c)} className="group overflow-hidden rounded-xl border border-slate-200 bg-white p-2 text-left transition hover:border-orange-400">{p ? <Photo src={p.imageUrl} alt={c} className="aspect-[1.5] w-full rounded-lg" /> : <div className="grid aspect-[1.5] place-items-center rounded-lg bg-[#e8eee8] text-xs text-[#52665f]">No catalog image</div>}<p className="flex min-h-14 items-center justify-between gap-1 px-1 text-xs font-medium">{c}<span className="text-slate-600">↗</span></p><span className="sr-only">Browse category {i + 1}</span></button>
          })}</div>
        </section>
        <section className="pb-12"><div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="mb-2 text-xs uppercase tracking-[.17em] text-[#31534b]">A more informed shortlist</p><h2 className="font-display text-3xl font-medium tracking-tight">Designed for your next decision.</h2></div><button onClick={() => browse(categories[0])} className="min-h-11 text-sm">See audio collection ↗</button></div><div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">{products.slice(0, 4).map(p => card(p))}</div></section>
      </main>
      <BundleSection key={bundles[0].id} products={products} proposal={bundles[0]} rules={rules} onAddToCart={onAddBundle} />
    </>}
    {view === "Explore" && <main className="mx-auto max-w-[1440px] px-5 py-10 md:px-12">
      <p className="text-xs uppercase tracking-widest text-orange-800">The connected catalog</p><h1 className="mb-3 mt-3 font-display text-4xl tracking-tight">{category === "All" ? "Good decisions start here." : category}</h1><p className="mb-8 text-sm text-slate-600">Fictional brands and specifications. Product photography is representative, not an exact SKU image.</p>
      <div className="mb-7 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-3 lg:grid-cols-5">
        <input aria-label="Search products" placeholder="Search products or brands" value={query} onChange={e => updateFilters({ query: e.target.value })} className="min-h-11 min-w-0 rounded-lg border border-slate-200 px-3 text-sm" />
        <select aria-label="Category" value={category} onChange={e => updateFilters({ category: e.target.value })} className="min-h-11 min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm">{["All", ...categories].map(c => <option key={c}>{c}</option>)}</select>
        <select aria-label="Brand" value={brand} onChange={e => updateFilters({ brand: e.target.value })} className="min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm">{["All", ...Array.from(new Set(products.map(p => p.brand)))].map(c => <option key={c} value={c}>{c === "All" ? "All brands" : c}</option>)}</select>
        <label className="text-xs text-slate-600">Up to {money(maxPrice * 100)}<input aria-label="Maximum price" type="range" min="15" max="250" value={maxPrice} onChange={e => updateFilters({ maxPrice: +e.target.value })} className="mt-2 block w-full accent-orange-600" /></label>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={stockOnly} onChange={e => updateFilters({ stockOnly: e.target.checked })} />In stock only</label>
      </div>
      <div className="mb-5 flex justify-between text-sm text-slate-600"><span>{filtered.length} products · Same-type comparison enabled</span><button onClick={() => updateFilters({ query: "", category: "All", brand: "All", maxPrice: 250, stockOnly: false })} className="min-h-11 underline">Reset</button></div>
      {filtered.length ? <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">{filtered.map(p => card(p))}</div> : <div className="rounded-2xl border border-dashed border-slate-300 p-12 text-center"><h2 className="text-2xl">No products fit these filters.</h2><p className="mt-3 text-slate-600">Reset your filters to explore the full catalog.</p></div>}
    </main>}
    {view === "Build a bundle" && <main className="py-10">
      {bundles.length > 1 && <section className="mx-auto mb-8 max-w-[1344px] px-5 md:px-12"><h2 className="font-display text-2xl">Published by the store</h2><div className="mt-4 grid gap-4 md:grid-cols-3">{bundles.slice(1).map(item => <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5"><h3 className="font-semibold">{item.name}</h3><ul className="my-3 space-y-1 text-sm text-slate-600">{item.items.map(line => <li key={line.productId}>{line.qty} × {products.find(product => product.id === line.productId)?.name ?? line.productId}</li>)}</ul><button type="button" disabled={cartPending} onClick={() => onAddBundle(item)} className="min-h-11 rounded-xl bg-[#e96a2c] px-4 text-sm font-semibold text-white disabled:opacity-50">Add bundle to bag</button></article>)}</div></section>}
      <BundleSection products={products} proposal={bundles[0]} rules={rules} onAddToCart={onAddBundle} />
    </main>}
    <footer className="mt-10 border-t border-slate-200 bg-white px-5 py-9 md:px-12"><div className="mx-auto flex max-w-[1344px] flex-wrap items-center justify-between gap-6"><div><Wordmark /><p className="mt-3 text-sm text-slate-600">Smarter Commerce.</p></div><Badge /><button onClick={onSignIn} className="min-h-11 text-sm underline">Open merchant workspace ↗</button></div><p className="mx-auto mt-7 max-w-[1344px] text-xs leading-5 text-slate-600">Rezalee prototype · Fictional brands, specs, prices, and inventory. Representative editorial imagery. No verified ratings, live AI, payments, or backend connection. Changes reset on reload.</p></footer>
    {(selected.length > 0 || selectionNote) && <div role="status" className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-24px)] max-w-xl -translate-x-1/2 rounded-2xl border border-white/20 bg-[#222135] p-3 text-white shadow-2xl">{selectionNote && <p className="px-2 pb-2 text-sm">{selectionNote}</p>}<div className="flex flex-wrap items-center justify-between gap-2"><span className="px-2 text-sm">{selected.length}/4 selected · {products.find(p => p.id === selected[0])?.kind || "None"}</span><button className="min-h-11 px-2 text-sm underline" onClick={() => { selected.forEach(onToggleCompare); setSelectionNote("") }}>Clear</button><Button disabled={selected.length < 2} onClick={() => setCompareOpen(true)}>Compare →</Button></div></div>}
    {compareOpen && <CompareView products={products.filter(p => selected.includes(p.id))} onClose={() => setCompareOpen(false)} onAddToCart={id => { setCompareOpen(false); onAddToCart(id) }} cartPending={cartPending} />}
    {detail && <ProductDetail product={detail} products={products} onClose={() => setDetail(null)} onAddToCart={id => { setDetail(null); onAddToCart(id) }} onOpen={setDetail} cartPending={cartPending} onAskAI={product => { setDetail(null); onOpenAI(`Help me evaluate ${product.name} and suggest compatible options.`, product.id) }} />}
  </>
}
