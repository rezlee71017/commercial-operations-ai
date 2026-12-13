import { useEffect, useState } from "react"
import type { MerchantProduct, Proposal, PublicProduct, Rules } from "../../types"
import { heroImage, money, categories } from "../../data/api"
import { Button, Modal, Photo, Wordmark } from "../shared/UI"
import Icon from "../shared/Icon"
import { CompareView, ProductDetail } from "./ShoppingTools"
import BundleSection from "../bundle/BundleSection"
import { usePersistedState } from "../../hooks/usePersistedState"
import { isStorefrontState, type StorefrontState } from "../../data/persistence"
import { trackEvent } from "../../data/events"

type Props = {
  bundles: Proposal[]
  rules: Rules
  onAddBundle: (proposal: Proposal) => Promise<boolean> | boolean
  products: MerchantProduct[]
  cartCount: number
  cartPending: boolean
  onAddToCart: (id: string) => void
  onOpenCart: () => void
  onSignIn: () => void
  onOpenAI: (initialMessage?: string, productId?: string) => void
  themeMode: "light" | "dark" | "system"
  onSetTheme: (mode: "light" | "dark" | "system") => void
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
  return <article className={`group min-w-0 rounded-2xl border bg-[var(--rz-surface)] p-3 transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-200/50 motion-reduce:transform-none motion-reduce:transition-none ${selected ? "border-[var(--rz-orange)] ring-1 ring-[var(--rz-orange-action)]" : "border-[var(--rz-border)]"}`}>
    <div className="relative overflow-hidden rounded-xl bg-[var(--rz-soft)]">
      <button className="block w-full focus-visible:ring-2 focus-visible:ring-[var(--rz-orange-action)]" onClick={() => { trackEvent({type:"view_product",productId:p.id}); onOpen(p) }} aria-label={`View ${p.name}`}><Photo src={p.imageUrl} alt={`${p.name} · representative ${p.kind.toLowerCase()} photography`} className="aspect-[1.23] w-full" /></button>
      <span className="absolute left-3 top-3 rounded-md bg-[var(--rz-surface)] px-2 py-1 text-xs font-semibold text-[var(--rz-text)]">{p.brand}</span>
      <button aria-label={`Add ${p.name} to bag`} disabled={!p.stock || cartPending} onClick={() => { trackEvent({type:"add_to_cart",productId:p.id}); onAddToCart(p.id) }} className="absolute bottom-3 right-3 grid min-h-11 min-w-11 place-items-center rounded-full bg-[var(--rz-surface)] text-[var(--rz-green)] shadow-sm focus-visible:ring-2 disabled:bg-[var(--rz-border)]"><Icon name="plus" /></button>
    </div>
    <div className="px-1 pt-3">
      <p className="text-xs text-[var(--rz-muted)]">{p.category} · {p.kind}</p>
      <div className="flex items-start justify-between gap-2"><button onClick={() => onOpen(p)} className="min-h-11 text-left text-base font-semibold tracking-tight">{p.name}</button><strong className="pt-3 text-sm">{money(p.priceCents)}</strong></div>
      <p className="min-h-10 text-sm leading-5 text-[var(--rz-muted)]">{Object.values(p.specs).slice(0, 2).join(" · ")}</p>
      {reason && <div className="my-3 rounded-lg bg-[var(--rz-green-soft)] p-3 text-sm text-[var(--rz-green)]"><span className="font-semibold">Why it fits</span><p className="mt-1">{p.strengths[0]}</p></div>}
      <div className="mt-2 flex items-center justify-between border-t border-[var(--rz-border)] pt-1 text-xs"><span className={p.stock ? "text-[var(--rz-success)]" : "text-[var(--rz-muted)]"}>{p.stock ? "● In stock" : "Out of stock"}</span><button aria-pressed={selected} onClick={() => onCompare(p.id)} className={`flex min-h-11 items-center gap-2 text-xs ${selected ? "text-[var(--rz-orange)]" : "text-[var(--rz-muted)]"}`}><Icon name="compare" size={15} />{selected ? "Selected" : "Compare"}</button></div>
    </div>
  </article>
}
export default function Storefront({ bundles, rules, onAddBundle, products, cartCount, cartPending, onAddToCart, onOpenCart, onSignIn, onOpenAI, themeMode, onSetTheme, selectedCompareIds, onToggleCompare }: Props) {
  const [filters, setFilters] = usePersistedState<StorefrontState>("storefront", {
    view: "Discover", category: "All", query: "", brand: "All", maxPrice: 2500, stockOnly: false, sortBy: "featured",
  }, isStorefrontState)
  const { view, category, query, brand, maxPrice, stockOnly, sortBy = "featured" } = filters
  const updateFilters = (patch: Partial<StorefrontState>) => setFilters(current => ({ ...current, ...patch }))
  const [detail, setDetail] = useState<PublicProduct | null>(null)
  const [aboutOpen, setAboutOpen] = useState(false)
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
    if (selected.length === 4) { setSelectionNote("You can compare up to four products at a time."); return }
    setSelectionNote(""); onToggleCompare(id)
  }
  const filtered = products.filter(p => (category === "All" || p.category === category) && (brand === "All" || p.brand === brand) && `${p.name} ${p.brand} ${p.kind} ${p.category}`.toLowerCase().includes(query.toLowerCase()) && p.priceCents <= maxPrice * 100 && (!stockOnly || p.stock > 0)).sort((a, b) => sortBy === "price-asc" ? a.priceCents - b.priceCents : sortBy === "price-desc" ? b.priceCents - a.priceCents : sortBy === "name" ? a.name.localeCompare(b.name) : products.indexOf(a) - products.indexOf(b))
  const card = (p: PublicProduct, reason = false) => <ProductCard key={p.id} product={p} selected={selected.includes(p.id)} onAddToCart={onAddToCart} onCompare={compare} onOpen={setDetail} reason={reason} cartPending={cartPending} />
  const navigate = (v: StorefrontState["view"]) => { updateFilters({ view: v }); window.scrollTo({ top: 0, behavior: "instant" }) }
  const browse = (c: string) => { updateFilters({ category: c, view: "Explore" }); window.scrollTo({ top: 0 }) }
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rz-border)] bg-[var(--rz-green-soft)] px-5 py-2 text-xs text-[var(--rz-muted)] md:px-12"><span>One connected platform. Smarter decisions on both sides.</span><button onClick={onSignIn} className="min-h-6 font-medium">Meet Rezalee for business ↗</button></div>
    <header className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-5 py-5 md:px-12">
      <button onClick={() => navigate("Discover")} aria-label="Rezalee home" className="min-h-11"><Wordmark /></button>
      <nav aria-label="Store" className="order-3 flex w-full gap-6 overflow-x-auto md:order-none md:w-auto">{(["Discover", "Explore", "Build a bundle"] as const).map(v => <button key={v} onClick={() => navigate(v)} className={`min-h-11 shrink-0 text-sm ${view === v ? "font-semibold text-[var(--rz-orange)]" : "text-[var(--rz-muted)]"}`}>{v === "Discover" && <span className="mr-1">✧</span>}{v}</button>)}</nav>
      <div className="flex items-center gap-3"><button type="button" onClick={() => onOpenAI()} className="min-h-11 rounded-lg bg-[var(--rz-purple)] px-4 text-sm font-semibold text-[var(--rz-bg)]">AI Mode</button><label className="sr-only" htmlFor="store-theme">Color theme</label><select id="store-theme" aria-label="Color theme" value={themeMode} onChange={event => onSetTheme(event.target.value as "light" | "dark" | "system")} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-xs"><option value="system">System theme</option><option value="light">Light</option><option value="dark">Dark</option></select><button aria-label="Merchant workspace" onClick={onSignIn} className="hidden min-h-11 items-center gap-2 rounded-lg border border-[var(--rz-border)] px-4 text-sm lg:flex"><Icon name="grid" size={16} />Workspace ↗</button><button onClick={onOpenCart} aria-label={`Shopping bag, ${cartCount} items`} className="flex min-h-11 items-center gap-2 rounded-lg px-2"><Icon name="bag" /><span className="text-sm">{cartCount}</span></button></div>
    </header>
    <div className="border-y border-[var(--rz-border)] bg-[var(--rz-surface)]"><div className="mx-auto flex max-w-[1500px] items-center gap-7 overflow-x-auto px-5 md:px-12">{categories.map((c, i) => <button key={c} onClick={() => browse(c)} className="min-h-12 shrink-0 text-xs text-[var(--rz-muted)]">{["◉", "↯", "⌘", "⌂", "↗", "◎", "▣", "◌", "⌁", "▣", "▤", "▥"][i]} <span className="ml-1">{c}</span></button>)}</div></div>
    {view === "Discover" && <>
      <main className="mx-auto max-w-[1440px] px-5 pt-8 md:px-12 md:pt-10">
        <section className="grid gap-5 lg:grid-cols-[1.18fr_1fr]">
          <div className="relative overflow-hidden rounded-[24px] border border-[var(--rz-border)] rz-sunset-hero p-6 md:p-10">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[.13em] text-[var(--rz-muted)]"><span className="h-2 w-2 rounded-full bg-[var(--rz-green)]" />Your needs. Connected to the right tech.</div>
            <h1 className="mb-5 mt-7 font-display text-[45px] font-medium leading-[1.07] tracking-[-.06em] md:text-[66px]">Less searching.<br />More <span className="text-[var(--rz-orange-action)]">knowing.</span></h1>
            <p className="max-w-md text-base leading-7 text-[var(--rz-muted)]">Meet your next upgrade with clarity. Discover, compare, and connect the tech that actually fits your life.</p>
            <form onSubmit={e => { e.preventDefault(); onOpenAI(request.trim()); setRequest("") }} className="mt-8 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-3 shadow-xl shadow-[var(--rz-muted)]/10">
              <label htmlFor="shopping-request" className="flex items-center gap-2 px-2 text-xs font-medium text-[var(--rz-muted)]"><Icon name="spark" size={16} /> Rezalee Advisor</label>
              <textarea id="shopping-request" aria-label="Shopping requirements" value={request} onChange={e => setRequest(e.target.value)} placeholder="Tell us what you need, not just a product name…" className="mt-2 min-h-16 w-full resize-none bg-transparent px-2 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--rz-orange-action)]" />
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="px-2 text-xs text-[var(--rz-muted)]">Your budget. Your priorities. Clear answers.</span><Button disabled={!request.trim()} className="min-w-11 px-3" aria-label="Find my match"><Icon name="arrow" size={18} /></Button></div>
            </form>
            <div className="mt-4 flex flex-wrap gap-2">{ADVISOR_PROMPTS.map((p, i) => <button key={p} onClick={() => { onOpenAI(p); setRequest("") }} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-xs text-[var(--rz-muted)]">{["◉", "⌘", "▣"][i]} {p} ↗</button>)}</div>
          </div>
          <div className="relative isolate min-h-[410px] overflow-hidden rounded-[24px] bg-[var(--rz-surface)] text-white">
            <Photo src={heroImage} alt="Over-ear headphones, representative of the Rezalee audio collection" className="absolute inset-0 -z-20 h-full w-full" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
            <div className="absolute left-6 right-6 top-6 flex justify-between"><span className="rounded-full border border-white/40 bg-black/40 px-3 py-2 text-xs backdrop-blur-md">THE FOCUS EDIT</span><span className="grid h-10 w-10 place-items-center rounded-full bg-[var(--rz-surface)]/90 text-black"><Icon name="spark" size={20} /></span></div>
            <div className="absolute bottom-7 left-7 right-7"><p className="mb-2 text-xs tracking-[.18em]">TUNE IN. TUNE EVERYTHING ELSE OUT.</p><h2 className="font-display text-4xl leading-tight tracking-tight">Find your focus.<br />Keep your world.</h2><div className="mt-5 flex items-center justify-between gap-3"><span className="text-sm text-white">Headphones chosen around your priorities.</span><button onClick={() => browse(categories[0])} aria-label="Explore audio" className="grid min-h-11 min-w-11 place-items-center rounded-full bg-[var(--rz-surface)] text-black"><Icon name="arrow" /></button></div></div>
          </div>
        </section>
        <div className="my-7 grid grid-cols-2 gap-4 border-b border-[var(--rz-border)] pb-7 md:grid-cols-4">{[
          ["compare", "Compare what matters", "Real differences. Clear trade-offs."],
          ["shield", "Check before you connect", "Compatibility, not assumptions."],
          ["inventory", "Better together", "Build a setup, not just a basket."],
          ["spark", "Intelligence with evidence", "Illustrative specs. Transparent reasoning."],
        ].map(([icon, title, text]) => <div key={title} className="flex gap-3"><span className="mt-1 text-[var(--rz-orange-action)]"><Icon name={icon as "compare"} size={21} /></span><div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">{text}</p></div></div>)}</div>
        <section className="pb-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="mb-2 text-xs font-medium uppercase tracking-[.17em] text-[var(--rz-muted)]">Explore with intention</p><h2 className="font-display text-3xl font-medium tracking-tight">Your world. Better connected.</h2></div><button onClick={() => navigate("Explore")} className="flex min-h-11 items-center gap-2 text-sm">Explore all categories <Icon name="arrow" size={17} /></button></div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">{categories.map((c, i) => {
            const p = products.find(p => p.category === c)
            return <button key={c} onClick={() => browse(c)} className="group overflow-hidden rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-2 text-left transition hover:border-[var(--rz-orange)]">{p ? <Photo src={p.imageUrl} alt={c} className="aspect-[1.5] w-full rounded-lg" /> : <div className="grid aspect-[1.5] place-items-center rounded-lg bg-[var(--rz-green-soft)] text-xs text-[var(--rz-muted)]">No catalog image</div>}<p className="flex min-h-14 items-center justify-between gap-1 px-1 text-xs font-medium">{c}<span className="text-[var(--rz-muted)]">↗</span></p><span className="sr-only">Browse category {i + 1}</span></button>
          })}</div>
        </section>
        <section className="pb-12"><div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="mb-2 text-xs uppercase tracking-[.17em] text-[var(--rz-muted)]">A more informed shortlist</p><h2 className="font-display text-3xl font-medium tracking-tight">Designed for your next decision.</h2></div><button onClick={() => browse(categories[0])} className="min-h-11 text-sm">See audio collection ↗</button></div><div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">{products.slice(0, 4).map(p => card(p))}</div></section>
      </main>
    </>}
    {view === "Explore" && <main className="mx-auto max-w-[1440px] px-5 py-10 md:px-12">
      <p className="text-xs uppercase tracking-widest text-[var(--rz-orange)]">The connected catalog</p><h1 className="mb-3 mt-3 font-display text-4xl tracking-tight">{category === "All" ? "Good decisions start here." : category}</h1><p className="mb-8 text-sm text-[var(--rz-muted)]">Compare declared specifications, check compatibility and see when details are unavailable.</p>
      <div className="mb-7 grid gap-3 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 md:grid-cols-3 lg:grid-cols-5">
        <input aria-label="Search products" placeholder="Search products or brands" value={query} onChange={e => updateFilters({ query: e.target.value })} className="min-h-11 min-w-0 rounded-lg border border-[var(--rz-border)] px-3 text-sm" />
        <select aria-label="Category" value={category} onChange={e => updateFilters({ category: e.target.value })} className="min-h-11 min-w-0 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm">{["All", ...categories].map(c => <option key={c}>{c}</option>)}</select>
        <select aria-label="Brand" value={brand} onChange={e => updateFilters({ brand: e.target.value })} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm">{["All", ...Array.from(new Set(products.map(p => p.brand)))].map(c => <option key={c} value={c}>{c === "All" ? "All brands" : c}</option>)}</select>
        <label className="text-xs text-[var(--rz-muted)]">Up to {money(maxPrice * 100)}<input aria-label="Maximum price" type="range" min="15" max="2500" step="25" value={maxPrice} onChange={e => updateFilters({ maxPrice: +e.target.value })} className="mt-2 block w-full accent-[var(--rz-orange-action)]" /></label>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={stockOnly} onChange={e => updateFilters({ stockOnly: e.target.checked })} />In stock only</label>
      </div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--rz-muted)]"><span>{filtered.length} products · Compare up to four items</span><label className="flex items-center gap-2 text-xs">Sort by<select aria-label="Sort products" value={sortBy} onChange={event => updateFilters({ sortBy: event.target.value as "featured" | "price-asc" | "price-desc" | "name" })} className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-2 text-xs text-[var(--rz-text)]"><option value="featured">Featured</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="name">Name</option></select></label><button onClick={() => updateFilters({ query: "", category: "All", brand: "All", maxPrice: 2500, stockOnly: false, sortBy: "featured" })} className="min-h-11 underline">Reset</button></div>
      {filtered.length ? <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">{filtered.map(p => card(p))}</div> : <div className="rounded-2xl border border-dashed border-[var(--rz-border)] p-12 text-center"><h2 className="text-2xl">No products fit these filters.</h2><p className="mt-3 text-[var(--rz-muted)]">Reset your filters to explore the full catalog.</p></div>}
    </main>}

    {view === "Build a bundle" && <main className="py-10">
      {bundles.length > 1 && <section className="mx-auto mb-8 max-w-[1344px] px-5 md:px-12"><h2 className="font-display text-2xl">Published by the store</h2><div className="mt-4 grid gap-4 md:grid-cols-3">{bundles.slice(1).map(item => <article key={item.id} className="rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5"><h3 className="font-semibold">{item.name}</h3><ul className="my-3 space-y-1 text-sm text-[var(--rz-muted)]">{item.items.map(line => <li key={line.productId}>{line.qty} × {products.find(product => product.id === line.productId)?.name ?? line.productId}</li>)}</ul><Button disabled={cartPending} onClick={() => void onAddBundle(item)}>Add bundle to bag</Button></article>)}</div></section>}
      {bundles[0] && <BundleSection products={products} proposal={bundles[0]} rules={rules} onAddToCart={onAddBundle} />}
    </main>}

    <footer className="mt-10 border-t border-[var(--rz-border)] bg-[var(--rz-surface)] px-5 py-9 md:px-12"><div className="mx-auto flex max-w-[1344px] flex-wrap items-center justify-between gap-6"><div><Wordmark /><p className="mt-3 text-sm text-[var(--rz-muted)]">Commerce, with intelligence.</p></div><div className="flex flex-wrap items-center gap-5"><button onClick={() => setAboutOpen(true)} className="min-h-11 text-sm underline">About Rezalee</button><button onClick={onSignIn} className="min-h-11 text-sm underline">Open merchant workspace ↗</button></div></div><p className="mx-auto mt-7 max-w-[1344px] text-xs leading-5 text-[var(--rz-muted)]">Catalog and analytics use synthetic demonstration records. Product availability and recommendations are illustrative; no real payment or purchase is made at checkout.</p></footer>
    {(selected.length > 0 || selectionNote) && <div role="status" className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-24px)] max-w-xl -translate-x-1/2 rounded-2xl border border-white/20 bg-[var(--rz-surface-raised)] p-3 text-white shadow-2xl">{selectionNote && <p className="px-2 pb-2 text-sm">{selectionNote}</p>}<div className="flex flex-wrap items-center justify-between gap-2"><span className="px-2 text-sm">{selected.length}/4 selected · {products.find(p => p.id === selected[0])?.kind || "None"}</span><button className="min-h-11 px-2 text-sm underline" onClick={() => { selected.forEach(onToggleCompare); setSelectionNote("") }}>Clear</button><Button disabled={selected.length < 2} onClick={() => setCompareOpen(true)}>Compare →</Button></div></div>}
    {compareOpen && <CompareView products={products.filter(p => selected.includes(p.id))} onClose={() => setCompareOpen(false)} onAddToCart={id => { setCompareOpen(false); onAddToCart(id) }} onAskAI={() => { setCompareOpen(false); onOpenAI("Compare my selected products. Explain the important differences, compatibility, and trade-offs using only catalog facts.") }} cartPending={cartPending} />}
    {aboutOpen && <Modal title="About Rezalee" onClose={() => setAboutOpen(false)}><p className="text-sm leading-7 text-[var(--rz-muted)]">Rezalee connects product discovery with intelligent commercial operations. The customer experience helps people explore, compare and build compatible setups; the merchant workspace helps teams review catalog, inventory and workflow decisions.</p><p className="mt-5 rounded-xl bg-[var(--rz-soft)] p-4 text-xs leading-5 text-[var(--rz-muted)]">This preview uses synthetic catalog and analytics records. Product details and availability are illustrative. Checkout is simulated: no real payment or fulfilment order is created.</p></Modal>}
    {detail && <ProductDetail product={detail} products={products} onClose={() => setDetail(null)} onAddToCart={id => { setDetail(null); onAddToCart(id) }} onOpen={setDetail} cartPending={cartPending} onAskAI={product => { setDetail(null); onOpenAI(`Help me evaluate ${product.name} and suggest compatible options.`, product.id) }} />}
  </>
}
