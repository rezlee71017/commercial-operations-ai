"use client"

import { useState } from "react"
import type { Proposal, PublicProduct } from "../../types"
import { heroImage, money, categories } from "../../data/api"
import { Badge, Button, Photo, Wordmark } from "../shared/UI"
import Icon from "../shared/Icon"
import BundleSection from "../bundle/BundleSection"
import { CompareView, ProductDetail } from "./ShoppingTools"
import { trackEvent } from "../../data/events"

type Props = {
  products: PublicProduct[]
  bundles: Proposal[]
  cartCount: number
  onAddToCart: (id: string) => void
  onAddBundle: (proposal: Proposal) => void
  onOpenCart: () => void
  onSignIn: () => void
  onOpenAI: (initialMessage?: string) => void
  darkTheme: boolean
  onToggleTheme: () => void
}

const ADVISOR_PROMPTS = [
  "Find headphones for commuting",
  "Build a portable work setup",
  "Find a phone within my budget",
]

export function ProductCard({ product: p, onAddToCart, onCompare, onOpen, selected = false, reason }: {
  product: PublicProduct
  onAddToCart: (id: string) => void
  onCompare: (id: string) => void
  onOpen: (p: PublicProduct) => void
  selected?: boolean
  reason?: boolean
}) {
  return (
    <article className={`group min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-3 transition duration-300 hover:-translate-y-1 hover:shadow-xl motion-reduce:transform-none motion-reduce:transition-none ${selected ? "border-[#e85706] ring-1 ring-[#e85706]" : ""}`}>
      <div className="relative overflow-hidden rounded-xl bg-[var(--rz-surface)] aspect-[1.23] w-full mb-2">
        <button
          className="block w-full focus-visible:ring-2 focus-visible:ring-[#e85706]"
          onClick={() => { trackEvent({ type: "view_product", productId: p.id }); onOpen(p) }}
          aria-label={`View ${p.name}`}
        >
          <Photo src={p.imageUrl} alt={`${p.name} representative photography`} />
        </button>
        <span className="absolute left-3 top-3 rounded-md bg-[var(--rz-surface-elevated)] px-2 py-1 text-xs font-semibold text-[var(--rz-text)]">{p.brand}</span>
        <button
          aria-label={`Add ${p.name} to bag`}
          disabled={!p.stock}
          onClick={() => { trackEvent({ type: "add_to_cart", productId: p.id }); onAddToCart(p.id) }}
          className="absolute bottom-3 right-3 grid min-h-11 min-w-11 place-items-center rounded-full bg-[var(--rz-surface-elevated)] text-[var(--rz-text-strong)] shadow-sm focus-visible:ring-2 disabled:bg-[var(--rz-border)]"
        >
          <Icon name="plus" />
        </button>
      </div>
      <div className="px-1 pt-3">
        <p className="text-xs text-[var(--rz-muted)]">{p.kind}</p>
        <div className="flex items-start justify-between gap-2">
          <button onClick={() => onOpen(p)} className="min-h-11 text-left text-base font-semibold tracking-tight">{p.name}</button>
          <strong className="pt-3 text-sm">{money(p.priceCents)}</strong>
        </div>
        <p className="min-h-10 text-sm leading-5 text-[var(--rz-muted)]">{Object.values(p.specs).slice(0, 2).join(" · ")}</p>
        {reason && (
          <div className="my-3 rounded-lg bg-[var(--rz-surface-elevated)] p-3 text-sm text-[var(--rz-text-strong)]">
            <span className="font-semibold">Why it fits</span>
            <p className="mt-1">{p.strengths[0]}</p>
          </div>
        )}
        <div className="mt-2 flex items-center justify-between border-t border-[var(--rz-border)] pt-1 text-xs">
          <span className={p.stock ? "text-emerald-600" : "text-[var(--rz-muted)]"}>{p.stock ? "✓ In stock" : "Out of stock"}</span>
          <button
            aria-pressed={selected}
            onClick={() => onCompare(p.id)}
            className={`flex min-h-11 items-center gap-2 text-xs ${selected ? "text-[#e85706]" : "text-[var(--rz-muted)]"}`}
          >
            <Icon name="compare" size={15} /> {selected ? "Selected" : "Compare"}
          </button>
        </div>
      </div>
    </article>
  )
}

export default function Storefront({ products, bundles, cartCount, onAddToCart, onAddBundle, onOpenCart, onSignIn, onOpenAI, darkTheme, onToggleTheme }: Props) {
  const [view, setView] = useState("Discover")
  const [category, setCategory] = useState("All")
  const [query, setQuery] = useState("")
  const [brand, setBrand] = useState("All")
  const [maxPrice, setMaxPrice] = useState(250)
  const [stockOnly, setStockOnly] = useState(false)
  const [detail, setDetail] = useState<PublicProduct | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [compareOpen, setCompareOpen] = useState(false)
  const [request, setRequest] = useState("")
  const [selectionNote, setSelectionNote] = useState("")

  const compare = (id: string) => {
    const p = products.find(p => p.id === id)
    if (!p) { setSelectionNote("This product is no longer available in the current catalog."); return }
    if (selected.includes(id)) { setSelected(s => s.filter(i => i !== id)); return }
    if (selected.length && products.find(p => p.id === selected[0])?.kind !== p.kind) { setSelectionNote("Compare products of the same type. Clear your selection to compare another type."); return }
    if (selected.length === 4) { setSelectionNote("You can compare up to four products at a time."); return }
    setSelectionNote(""); setSelected(s => [...s, id])
  }

  const filtered = products.filter(p =>
    (category === "All" || p.category === category) &&
    (brand === "All" || p.brand === brand) &&
    `${p.name} ${p.brand} ${p.kind} ${p.category}`.toLowerCase().includes(query.toLowerCase()) &&
    p.priceCents <= maxPrice * 100 &&
    (!stockOnly || p.stock > 0)
  )

  const card = (p: PublicProduct, reason = false) => <ProductCard key={p.id} product={p} selected={selected.includes(p.id)} onAddToCart={onAddToCart} onCompare={compare} onOpen={setDetail} reason={reason} />
  const navigate = (v: string) => { setView(v); window.scrollTo({ top: 0, behavior: "instant" }) }
  const browse = (c: string) => { setCategory(c); setView("Explore"); window.scrollTo({ top: 0 }) }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rz-border)] bg-[var(--rz-surface)] px-5 py-2 text-xs text-[var(--rz-text)] md:px-12">
        <span>One connected platform. Smarter decisions on both sides.</span>
        <button onClick={onSignIn} className="min-h-6 font-medium">Meet REZLEE for business →</button>
      </div>

      <header className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-5 py-5 md:px-12">
        <button onClick={() => navigate("Discover")} aria-label="REZLEE home" className="min-h-11">
          <Wordmark />
        </button>
        <nav aria-label="Store" className="order-3 flex w-full gap-6 overflow-x-auto md:order-none md:w-auto">
          {["Discover", "Explore", "Build a bundle"].map(v => (
            <button key={v} onClick={() => navigate(v)} className={`min-h-11 shrink-0 text-sm ${view === v ? "font-semibold text-[#e85706]" : "text-[var(--rz-muted)]"}`}>
              {v === "Discover" && <span className="mr-1" aria-hidden="true">✦</span>}{v}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <button aria-label="Merchant workspace" onClick={onSignIn} className="hidden min-h-11 items-center gap-2 rounded-lg border border-[var(--rz-border)] px-4 text-sm lg:flex">
            <Icon name="grid" size={16} /> Workspace →
          </button>
          <button onClick={onOpenCart} aria-label={`Shopping bag, ${cartCount} items`} className="flex min-h-11 items-center gap-2 rounded-lg px-2">
            <Icon name="bag" />
            <span className="text-sm">{cartCount}</span>
          </button>
        </div>
      </header>

      <div className="border-y border-[var(--rz-border)] bg-[var(--rz-surface-elevated)]">
        <div className="mx-auto flex max-w-[1500px] items-center gap-7 overflow-x-auto px-5 md:px-12">
          {categories.map((c, i) => (
            <button key={c} onClick={() => browse(c)} className="min-h-12 shrink-0 text-xs text-[var(--rz-muted)]">
              <span className="ml-1">{c}</span>
            </button>
          ))}
        </div>
      </div>

      {view === "Discover" && (
        <>
          <main className="mx-auto max-w-[1440px] px-5 pt-8 md:px-12 md:pt-10">
            <section className="grid gap-5 lg:grid-cols-[1.18fr_1fr]">
              <div className="relative overflow-hidden rounded-[24px] border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-6 md:p-10">
                <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[.13em] text-[var(--rz-text)]">
                  <span className="h-2 w-2 rounded-full bg-[#6c54d4]" /> Your needs. Connected to the right tech.
                </div>
                <h1 className="mb-5 mt-7 font-display text-[45px] font-medium leading-[1.07] tracking-[-.06em] md:text-[66px]">
                  Less searching.<br /> More <span className="text-[#e85706]">knowing.</span>
                </h1>
                <p className="max-w-md text-base leading-7 text-[var(--rz-muted)]">Meet your next upgrade with clarity. Discover, compare, and connect the tech that actually fits your life.</p>
                <form
                  onSubmit={e => { e.preventDefault(); onOpenAI(request.trim()); setRequest("") }}
                  className="mt-8 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-3 shadow-xl shadow-black/10"
                >
                  <label htmlFor="shopping-request" className="flex items-center gap-2 px-2 text-xs font-medium text-[var(--rz-text)]">
                    <Icon name="spark" size={16} /> REZLEE ADVISOR
                  </label>
                  <textarea
                    id="shopping-request"
                    aria-label="Shopping requirements"
                    value={request}
                    onChange={e => setRequest(e.target.value)}
                    placeholder="Tell us what you need, not just a product name"
                    className="mt-2 min-h-16 w-full resize-none bg-transparent px-2 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#e85706]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2 text-xs text-[var(--rz-muted)]">Your budget. Your priorities. Clear answers.</span>
                    <Button disabled={!request.trim()} className="min-w-11 px-3" aria-label="Find my match">
                      <Icon name="arrow" size={18} />
                    </Button>
                  </div>
                </form>
                <div className="mt-4 flex flex-wrap gap-2">
                  {ADVISOR_PROMPTS.map((p, i) => (
                    <button key={p} onClick={() => { onOpenAI(p); setRequest("") }} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-xs text-[var(--rz-text)]">
                      {p} →
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative isolate min-h-[410px] overflow-hidden rounded-[24px] bg-[#20252a] text-white">
                <Photo src={heroImage} alt="Over-ear headphones, representative of the REZLEE audio collection" className="absolute inset-0 -z-20 h-full w-full object-cover" />
                <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#121827] via-[#121827]/10 to-transparent" />
                <div className="absolute left-6 right-6 top-6 flex justify-between">
                  <span className="rounded-full border border-white/40 bg-black/40 px-3 py-2 text-xs backdrop-blur-md">THE FOCUS EDIT</span>
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-white/90 text-black">
                    <Icon name="spark" size={20} />
                  </span>
                </div>
                <div className="absolute bottom-7 left-7 right-7">
                  <p className="mb-2 text-xs tracking-[.18em]">TUNE IN. TUNE EVERYTHING ELSE OUT.</p>
                  <h2 className="font-display text-4xl leading-tight tracking-tight">Find your focus.<br /> Keep your world.</h2>
                  <div className="mt-5 flex items-center justify-between gap-3">
                    <span className="text-sm text-white">Headphones chosen around your priorities.</span>
                    <button onClick={() => browse(categories[0])} aria-label="Explore audio" className="grid min-h-11 min-w-11 place-items-center rounded-full bg-white text-black">
                      <Icon name="arrow" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <div className="my-7 grid grid-cols-2 gap-4 border-b border-[var(--rz-border)] pb-7 md:grid-cols-4">
              {[
                ["compare", "Compare what matters", "Real differences. Clear trade-offs."],
                ["shield", "Check before you connect", "Compatibility, not assumptions."],
                ["inventory", "Better together", "Build a setup, not just a basket."],
                ["spark", "Intelligence with evidence", "Demo specs. Transparent reasoning."],
              ].map(([icon, title, text]) => (
                <div key={title} className="flex gap-3">
                  <span className="mt-1 text-[#e85706]"><Icon name={icon as any} size={21} /></span>
                  <div>
                    <h3 className="text-sm font-semibold">{title}</h3>
                    <p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">{text}</p>
                  </div>
                </div>
              ))}
            </div>

            <section className="pb-10">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="mb-2 text-xs font-medium uppercase tracking-[.17em] text-[var(--rz-text)]">Explore with intention</p>
                  <h2 className="font-display text-3xl font-medium tracking-tight">Your world. Better connected.</h2>
                </div>
                <button onClick={() => navigate("Explore")} className="flex min-h-11 items-center gap-2 text-sm">
                  Explore all categories <Icon name="arrow" size={17} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
                {categories.map((c, i) => {
                  const p = products.find(p => p.category === c)
                  return (
                    <button key={c} onClick={() => browse(c)} className="group overflow-hidden rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-2 text-left transition hover:border-[#e85706]">
                      {p ? <Photo src={p.imageUrl} alt={c} className="aspect-[1.5] w-full rounded-lg" /> : <div className="grid aspect-[1.5] place-items-center rounded-lg bg-[var(--rz-surface-elevated)] text-xs text-[var(--rz-muted)]">No catalog image</div>}
                      <p className="flex min-h-14 items-center justify-between gap-1 px-1 text-xs font-medium">{c} <span className="text-[var(--rz-muted)]">→</span></p>
                      <span className="sr-only">Browse category {i + 1}</span>
                    </button>
                  )
                })}
              </div>
            </section>

            <section className="pb-12">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="mb-2 text-xs uppercase tracking-[.17em] text-[var(--rz-text)]">A more informed shortlist</p>
                  <h2 className="font-display text-3xl font-medium tracking-tight">Designed for your next decision.</h2>
                </div>
                <button onClick={() => browse(categories[0])} className="min-h-11 text-sm">See audio collection →</button>
              </div>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
                {products.slice(0, 4).map(p => card(p))}
              </div>
            </section>
          </main>
          <BundleSection products={products} proposal={bundles[0]} onAddToCart={onAddBundle} />
        </>
      )}
      {view === "Explore" && (
        <main className="mx-auto max-w-[1440px] px-5 py-10 md:px-12">
          <p className="text-xs uppercase tracking-widest text-[#e85706]">The connected catalog</p>
          <h1 className="mb-3 mt-3 font-display text-4xl tracking-tight">{category === "All" ? "Good decisions start here." : category}</h1>
          <p className="mb-8 text-sm text-[var(--rz-muted)]">Fictional brands and specifications. Product photography is representative, not an exact SKU image.</p>
          <div className="mb-7 grid gap-3 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-4 md:grid-cols-3 lg:grid-cols-5">
            <input aria-label="Search products" placeholder="Search products or brands" value={query} onChange={e => setQuery(e.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[var(--rz-border)] px-3 text-sm" />
            <select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)} className="min-h-11 min-w-0 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] px-3 text-sm">
              {["All", ...categories].map(c => <option key={c}>{c}</option>)}
            </select>
            <select aria-label="Brand" value={brand} onChange={e => setBrand(e.target.value)} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] px-3 text-sm">
              {["All", ...Array.from(new Set(products.map(p => p.brand)))].map(c => <option key={c} value={c}>{c === "All" ? "All brands" : c}</option>)}
            </select>
            <label className="text-xs text-[var(--rz-muted)]">Up to {money(maxPrice * 100)}</label>
            <input aria-label="Maximum price" type="range" min="15" max="250" value={maxPrice} onChange={e => setMaxPrice(+e.target.value)} className="mt-2 block w-full accent-[#e85706]" />
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={stockOnly} onChange={e => setStockOnly(e.target.checked)} /> In stock only
            </label>
          </div>
          <div className="mb-5 flex justify-between text-sm text-[var(--rz-muted)]">
            <span>{filtered.length} products · Same-type comparison enabled</span>
            <button onClick={() => { setQuery(""); setCategory("All"); setBrand("All"); setMaxPrice(250); setStockOnly(false) }} className="min-h-11 underline">Reset</button>
          </div>
          {filtered.length ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">{filtered.map(p => card(p))}</div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--rz-border)] p-12 text-center">
              <h2 className="text-2xl">No products fit these filters.</h2>
              <p className="mt-3 text-[var(--rz-muted)]">Reset your filters to explore the full demo catalog.</p>
            </div>
          )}
        </main>
      )}
      {view === "Build a bundle" && (
        <main className="py-10">{bundles.map(p => <BundleSection key={p.id} products={products} proposal={p} onAddToCart={onAddBundle} />)}</main>
      )}

      <footer className="mt-10 border-t border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] px-5 py-9 md:px-12">
        <div className="mx-auto flex max-w-[1344px] flex-wrap items-center justify-between gap-6">
          <div>
            <Wordmark />
            <p className="mt-3 text-sm text-[var(--rz-muted)]">Smarter Commerce.</p>
          </div>
          <Badge />
          <button onClick={onSignIn} className="min-h-11 text-sm underline">Open merchant workspace →</button>
        </div>
        <p className="mx-auto mt-7 max-w-[1344px] text-xs leading-5 text-[var(--rz-muted)]">
          REZLEE prototype · Fictional brands, specs, prices, and inventory. Representative editorial imagery. No verified ratings, live AI, payments, or backend connection. Changes reset on reload.
        </p>
      </footer>

      {(selected.length > 0 || selectionNote) && (
        <div role="status" className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-24px)] max-w-xl -translate-x-1/2 rounded-2xl border border-white/20 bg-[#222135] p-3 text-white shadow-2xl">
          {selectionNote && <p className="px-2 pb-2 text-sm">{selectionNote}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="px-2 text-sm">{selected.length}/4 selected · {products.find(p => p.id === selected[0])?.kind || "None"}</span>
            <button className="min-h-11 px-2 text-sm underline" onClick={() => { setSelected([]); setSelectionNote("") }}>Clear</button>
            <Button disabled={selected.length < 2} onClick={() => setCompareOpen(true)}>Compare +</Button>
          </div>
        </div>
      )}
      {compareOpen && <CompareView products={products.filter(p => selected.includes(p.id))} onClose={() => setCompareOpen(false)} onAddToCart={id => { setCompareOpen(false); onAddToCart(id) }} />}
      {detail && <ProductDetail product={detail} products={products} onClose={() => setDetail(null)} onAddToCart={id => { setDetail(null); onAddToCart(id) }} onOpen={setDetail} />}
    </>
  )
}
