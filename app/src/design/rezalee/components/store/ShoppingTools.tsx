import { describe } from "../../data/description"
import { priceHistory, SAMPLE_HISTORY_NOTE } from "../../../../core/price-history"
import { Community } from "../shared/Community"
import { checkFit, FIT_LABEL } from "../../data/compatibility"
import type { MerchantProduct } from "../../types"
import { useEffect, useMemo, useState } from "react"
import type { PublicProduct, Proposal } from "../../types"
import { money, getComparisonSummary } from "../../data/api"
import { Button, EmptyState, Modal, Photo } from "../shared/UI"
import { seedReviews } from "../../data/sample-feedback"
import { productFallback } from "../../data/productImages"
import { comparableSpecKeys } from "../../data/compare"
import { CopyButton } from "./ShopExtras"
import { glossaryFor, upgradeOptions } from "../../data/needs"

export function CompareView({ products, onClose, onAddToCart, onAskAI, cartCount = 0, cartPending = false }: {
  products: PublicProduct[]
  onClose: () => void
  onAddToCart: (id: string) => Promise<boolean> | boolean
  onAskAI: () => void
  cartCount?: number
  cartPending?: boolean
}) {
  const [differences, setDifferences] = useState(false)
  const [pinnedId, setPinnedId] = useState<string | null>(null)
  const [addedProductId, setAddedProductId] = useState<string | null>(null)
  const [addError, setAddError] = useState("")
  const [adding, setAdding] = useState<string[]>([])
  const addProduct = async (id: string) => {
    setAdding(current => [...current, id])
    setAddError("")
    try {
      const added = await onAddToCart(id)
      if (added) setAddedProductId(id)
      else setAddError("This item could not be added. Check the current quote and availability.")
    } catch {
      setAddError("This item could not be added. Check the current quote and availability.")
    } finally {
      setAdding(current => current.filter(item => item !== id))
    }
  }
  const validProducts = products.filter(product => Boolean(product.id && product.kind))
  const orderedProducts = [...validProducts].sort((a, b) => a.id === pinnedId ? -1 : b.id === pinnedId ? 1 : 0)
  const productsKey = useMemo(() => JSON.stringify(products.map(product => [product.id, product.priceCents])), [products])
  const [summaryState, setSummaryState] = useState<{ key: string; value: Awaited<ReturnType<typeof getComparisonSummary>> } | null>(null)
  useEffect(() => {
    let active = true
    getComparisonSummary(products).then(result => { if (active) setSummaryState({ key: productsKey, value: result }) })
    return () => { active = false }
  }, [products, productsKey])
  const summary = summaryState?.key === productsKey ? summaryState.value : null

  const sameKind = orderedProducts.length > 0 && orderedProducts.every(product => product.kind === orderedProducts[0].kind)
  const crossCategory = new Set(orderedProducts.map(product => product.category)).size > 1
  const comparableBest = (key: string): string | null => {
    if (!sameKind) return null
    const normalized = key.toLowerCase()
    const lowerIsBetter = /weight|thickness|latency|delay|response time/.test(normalized)
    const higherIsBetter = /battery life|capacity|speed|resolution|coverage|power|output|refresh rate/.test(normalized)
    if (!lowerIsBetter && !higherIsBetter) return null
    const parsed = orderedProducts.map(product => {
      const raw = product.specs[key]
      if (!raw) return null
      const match = raw.replace(/,/g, "").match(/^\s*(\d+(?:\.\d+)?)\s*([a-zA-Z%]+)?\s*$/)
      return match ? { id: product.id, value: Number(match[1]), unit: (match[2] ?? "").toLowerCase() } : null
    })
    if (parsed.length < 2 || parsed.some(item => item === null)) return null
    const units = new Set(parsed.map(item => item!.unit))
    if (units.size !== 1) return null
    const best = parsed.reduce((current, item) => {
      if (!item) return current
      if (!current) return item
      return lowerIsBetter ? (item.value < current.value ? item : current) : (item.value > current.value ? item : current)
    }, null as { id: string; value: number; unit: string } | null)
    return best?.id ?? null
  }

  const cheapest = summary?.lowestPriceCents ?? null
  if (orderedProducts.length < 2 || orderedProducts.length > 4) {
    return <Modal title="Comparison unavailable" onClose={onClose}>
      <div className="py-8 text-center"><p className="text-sm text-[var(--rz-muted)]">Select two to four products. Removed or unavailable products are excluded automatically.</p><Button className="mt-5" onClick={onClose}>Return to products</Button></div>
    </Modal>
  }

  const comparableRows = comparableSpecKeys(orderedProducts, differences)
  const varies = (value: (p: PublicProduct) => string) => !differences || new Set(orderedProducts.map(value)).size > 1
  const hiddenRows = differences ? comparableSpecKeys(orderedProducts, false).length - comparableRows.length + [(p: PublicProduct) => p.category, (p: PublicProduct) => p.kind, (p: PublicProduct) => String(p.priceCents)].filter(f => !varies(f)).length : 0
  const onlyHere = (product: PublicProduct) => Object.entries(product.specs).filter(([key, value]) => orderedProducts.every(other => other.id === product.id || other.specs[key] !== value)).map(([key, value]) => `${key}: ${value}`)
  return <Modal title="Compare products" onClose={onClose}>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-[var(--rz-muted)]">{crossCategory ? "These products span different categories. Only specification fields recorded for every selected product are shown; category-specific details and compatibility are not inferred." : "Unrecorded fields remain unknown. Numeric best-value highlights are limited to same-type comparisons with matching units."}</p>
      <button aria-pressed={differences} onClick={() => setDifferences(value => !value)} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">{differences ? "Show all specifications" : "Show only differences"}</button>
    </div>
    {addedProductId && <p role="status" aria-live="polite" className="mb-3 rounded-lg bg-[var(--rz-green-soft)] px-3 py-2 text-sm text-[var(--rz-green)]">Added {orderedProducts.find(product => product.id === addedProductId)?.name ?? "product"} to your bag. Bag now contains {cartCount} items.</p>}{addError && <p role="alert" className="mb-3 rounded-lg bg-[var(--rz-danger-soft)] px-3 py-2 text-sm text-[var(--rz-danger)]">{addError}</p>}
    {differences && <section aria-label="Differences" className="mb-4 grid gap-3 md:grid-cols-2">{orderedProducts.map(product => <div key={product.id} className="rounded-xl border border-[var(--rz-orange)] bg-[var(--rz-orange-soft)] p-3 text-xs"><p className="text-sm font-semibold">Only {product.name}</p>{onlyHere(product).length ? <ul className="mt-1 list-disc pl-4">{onlyHere(product).map(line => <li key={line}>{line}</li>)}</ul> : <p className="mt-1">No specification is unique to this one.</p>}</div>)}<p className="text-xs text-[var(--rz-muted)] md:col-span-2">{hiddenRows} identical rows are hidden.</p></section>}
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="sticky top-0 z-10 bg-[var(--rz-surface)]"><tr>
          <th className="w-36 p-3 text-[var(--rz-muted)]">Your shortlist</th>
          {orderedProducts.map(product => <th key={product.id} className="min-w-44 p-3 align-top">
            <Photo src={product.imageUrl} alt={product.name} fallbackSrc={productFallback(product.category)} className="mb-3 aspect-[1.3] w-full rounded-xl" />
            <span className="block text-xs font-normal text-[var(--rz-muted)]">{product.brand}</span>
            <span className="mt-1 block text-base">{product.name}</span>
            <span className="my-2 block">{money(product.priceCents)}</span>
            <span className="block text-xs font-normal text-[var(--rz-orange)]">{cheapest !== null && product.priceCents === cheapest ? "Lowest price" : cheapest !== null ? `${money(summary?.priceDeltaCentsByProductId[product.id] ?? 0)} more` : "Price unavailable"}</span>
            <button type="button" onClick={() => setPinnedId(current => current === product.id ? null : product.id)} aria-pressed={pinnedId === product.id} className="mt-3 min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">{pinnedId === product.id ? "✓ Pinned first" : "Pin product"}</button>
          </th>)}
        </tr></thead>
        <tbody>
          {varies(p => p.category) && <tr className="border-t border-[var(--rz-border)]"><th className="p-3 font-medium">Category</th>{orderedProducts.map(product => <td key={product.id} className="p-3">{product.category}</td>)}</tr>}
          {varies(p => p.kind) && <tr className="border-t border-[var(--rz-border)]"><th className="p-3 font-medium">Product type</th>{orderedProducts.map(product => <td key={product.id} className="p-3">{product.kind}</td>)}</tr>}
          {varies(p => String(p.priceCents)) && <tr className="border-t border-[var(--rz-border)] bg-[var(--rz-green-soft)]/70"><th className="p-3 font-medium">Price</th>{orderedProducts.map(product => <td key={product.id} className={`p-3 ${cheapest !== null && product.priceCents === cheapest ? "font-semibold text-[var(--rz-success)]" : ""}`}>{money(product.priceCents)}{cheapest !== null && product.priceCents === cheapest && <span className="mt-1 block text-xs">Best listed price</span>}</td>)}</tr>}
          {comparableRows.map(key => {
            const bestId = comparableBest(key)
            const presentCount = orderedProducts.filter(product => Boolean(product.specs[key])).length
            return <tr key={key} className="border-t border-[var(--rz-border)]"><th className="p-3 font-medium">{key}{presentCount < orderedProducts.length && <span className="mt-1 block text-[10px] font-normal text-[var(--rz-muted)]">Category-specific</span>}</th>{orderedProducts.map(product => <td key={product.id} className={`p-3 ${bestId === product.id ? "bg-[var(--rz-green-soft)]/70 font-semibold text-[var(--rz-success)]" : ""}`}>{product.specs[key] ?? "Not recorded"}{bestId === product.id && <span className="mt-1 block text-xs">Best recorded value</span>}</td>)}</tr>
          })}
          <tr className="border-t border-[var(--rz-border)]"><th className="p-3 font-medium">Advantages</th>{orderedProducts.map(product => <td key={product.id} className="p-3 align-top">{product.strengths.join(" · ")}</td>)}</tr>
          <tr className="border-t border-[var(--rz-border)]"><th className="p-3 font-medium">Trade-off</th>{orderedProducts.map(product => <td key={product.id} className="p-3 align-top">{product.limitation}</td>)}</tr>
          <tr className="border-t border-[var(--rz-border)]"><th className="p-3 font-medium">Availability</th>{orderedProducts.map(product => <td key={product.id} className="p-3">{product.isSynthetic ? "Availability not verified" : product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}<Button disabled={product.stock < 1 || cartPending || adding.includes(product.id)} onClick={() => void addProduct(product.id)} className="mt-3">{adding.includes(product.id) ? "Adding…" : addedProductId === product.id ? "✓ Added" : product.stock < 1 ? "Out of stock" : "Add to bag"}</Button></td>)}</tr>
        </tbody>
      </table>
    </div>
    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-orange-soft)] p-5"><div className="min-w-0 flex-1"><h3 className="font-semibold">The Rezalee take</h3><p className="mt-2 text-sm leading-6">{cheapest !== null ? `The lowest listed price is ${money(cheapest)} (${orderedProducts.find(product => product.id === summary?.lowestProductId)?.name}). ` : "Price comparison is unavailable. "}{sameKind && orderedProducts[0]?.kind === "Headphones" ? "For focus, look for ANC; passive isolation is not active cancellation. Longer battery life may come with more weight. Microphone quality has not been independently tested." : "Only numeric specifications with matching units and a known comparison direction are highlighted for same-type products. Unrecorded values remain unknown."}</p></div><Button onClick={onAskAI}>Ask AI about this comparison →</Button></div>
    <section className="mt-5 rounded-xl border border-[var(--rz-border)] p-5"><h3 className="font-semibold">Best for whom?</h3><div className="mt-3 grid gap-3 md:grid-cols-2">{orderedProducts.map(product => <div key={product.id} className="rounded-lg bg-[var(--rz-bg)] p-3"><p className="text-sm font-semibold">{product.name}</p><p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">Catalog-listed strengths: {product.strengths.length ? product.strengths.slice(0, 2).join(" · ") : "Not recorded"}. Trade-off: {product.limitation || "Not recorded"}</p></div>)}</div><p className="mt-3 text-[10px] text-[var(--rz-muted)]">These are catalog descriptions, not independent product tests.</p></section>
  </Modal>
}
function FitChecker({ product, products }: { product: PublicProduct; products: PublicProduct[] }) {
  const [otherId, setOtherId] = useState("")
  const other = products.find(item => item.id === otherId)
  const fit = other ? checkFit(product as MerchantProduct, other as MerchantProduct) : null
  return <section className="my-6 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-orange-soft)] p-5"><h3 className="text-xl">Will they work together?</h3>
    <select aria-label="Check compatibility with" value={otherId} onChange={event => setOtherId(event.target.value)} className="mt-3 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"><option value="">Choose your laptop, phone or another product…</option>{products.filter(item => item.id !== product.id).map(item => <option key={item.id} value={item.id}>{item.name} ({item.kind})</option>)}</select>
    {fit && <div role="status" className="mt-3 text-sm"><p className="font-semibold">{FIT_LABEL[fit.state]}</p><p className="mt-1">{fit.state === "condition" ? `If ${fit.reason}` : fit.reason}</p><p className="mt-2 text-xs text-[var(--rz-muted)]">Worked out from listed specifications, not tested hardware.</p></div>}
  </section>
}

function PriceHistoryCard({ id, priceCents }: { id: string; priceCents: number }) {
  const { points, lowCents, highCents } = priceHistory(id, priceCents)
  const span = Math.max(highCents - lowCents, 1)
  const line = points.map((point, i) => `${(i / (points.length - 1)) * 300},${66 - ((point.priceCents - lowCents) / span) * 58}`).join(" ")
  return <section className="my-6 rounded-xl border border-[var(--rz-border)] p-4" aria-label="Price history"><div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold">Price history, 12 weeks</h3><span className="rounded-full bg-[var(--rz-warning-soft)] px-2 py-1 text-[10px] text-[var(--rz-warning)]">Sample data</span></div>
    <svg viewBox="0 0 300 70" preserveAspectRatio="none" className="mt-3 h-20 w-full text-[var(--rz-orange)]" role="img" aria-label={`Sample prices between ${money(lowCents)} and ${money(highCents)}, ending at ${money(priceCents)}`}><polyline points={line} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
    <p className="mt-2 text-xs text-[var(--rz-muted)]">Low {money(lowCents)} · High {money(highCents)} · Today {money(priceCents)}</p><p className="mt-1 text-[10px] text-[var(--rz-muted)]">{SAMPLE_HISTORY_NOTE}</p></section>
}

export function ProductDetail({ product: p, products, publishedBundles = [], onClose, onAddToCart, onOpen, onAskAI, cartPending = false, ownedIds = [], onToggleOwned, onUseInPlan, watching, onToggleWatch }: {
  watching?: boolean
  onToggleWatch?: (id: string) => void
  onUseInPlan?: (id: string) => void
  product: PublicProduct
  products: PublicProduct[]
  publishedBundles?: Proposal[]
  onClose: () => void
  onAddToCart: (id: string) => void
  onOpen: (p: PublicProduct) => void
  onAskAI: (product: PublicProduct, question?: string) => void
  cartPending?: boolean
  ownedIds?: string[]
  onToggleOwned?: (id: string) => void
}) {
  const [question, setQuestion] = useState("")
  const [zoomOpen, setZoomOpen] = useState(false)
  const alternatives = products.filter(i => i.id !== p.id && i.kind === p.kind && (i.isSynthetic || i.stock > 0))
  const complements = products.filter(i => p.complementaryWith.includes(i.id) && (i.isSynthetic || i.stock > 0))
  const upgrades = upgradeOptions(p.id, products)
  const productReviews = seedReviews.filter(review => review.productId === p.id)
  const averageRating = productReviews.length ? productReviews.reduce((sum, review) => sum + review.rating, 0) / productReviews.length : 0
  const ratingBreakdown = [5,4,3,2,1].map(rating => ({ rating, count: productReviews.filter(review => review.rating === rating).length }))
  return <><Modal title={p.name} onClose={onClose}><nav aria-label="Breadcrumb" className="mb-5 text-xs text-[var(--rz-muted)]"><ol className="flex flex-wrap items-center gap-2"><li>Store</li><li aria-hidden="true">/</li><li>{p.category}</li><li aria-hidden="true">/</li><li aria-current="page" className="font-medium text-[var(--rz-text)]">{p.name}</li></ol></nav><div className="mb-4"><CopyButton label="Copy product link" text={() => `${window.location.origin}/product/${encodeURIComponent(p.id)}`} /></div><div className="grid gap-6 md:grid-cols-2"><figure className="rz-image-zoom m-0 overflow-hidden rounded-2xl" role="group" aria-label={`Product image for ${p.name}`}><button type="button" onClick={()=>setZoomOpen(true)} aria-label={`Zoom image of ${p.name}`} className="block w-full cursor-zoom-in"><Photo src={p.imageUrl} alt={`${p.name} by ${p.brand}, representative ${p.kind.toLowerCase()} photography`} fallbackSrc={productFallback(p.category)} className="aspect-square w-full rounded-2xl" /></button><figcaption className="sr-only">{p.name} · illustrative product image. Select to enlarge.</figcaption></figure><div><p className="text-xs tracking-wider text-[var(--rz-orange)]">{p.brand} / {p.kind}</p><p className="my-4 text-3xl font-semibold">{money(p.priceCents)}</p><p className={`text-sm ${p.isSynthetic ? "text-[var(--rz-muted)]" : "text-[var(--rz-success)]"}`}>{p.isSynthetic ? "Availability not verified" : p.stock ? `${p.stock} available` : "Currently out of stock"}</p><ul className="my-5 space-y-2 text-sm">{p.strengths.map(s => <li key={s}>✓ {s}</li>)}</ul><p className="mb-5 rounded-xl bg-[var(--rz-warning-soft)] p-3 text-sm text-[var(--rz-warning)]">Know the trade-off: {p.limitation}</p><div className="flex flex-wrap gap-2"><Button disabled={p.stock < 1 || cartPending} onClick={() => onAddToCart(p.id)}>Add to bag →</Button><button type="button" className="min-h-11 rounded-xl border border-[var(--rz-border)] px-4 py-3 text-sm font-semibold text-[var(--rz-green)]" onClick={() => onAskAI(p)}>Ask AI about this product</button>{onToggleOwned && <button type="button" aria-pressed={ownedIds.includes(p.id)} onClick={() => onToggleOwned(p.id)} className="min-h-11 rounded-xl border border-[var(--rz-border)] px-4 py-3 text-xs">{ownedIds.includes(p.id) ? "✓ In My Setup" : "I own this"}</button>}</div></div></div>
    <p className="my-4 text-xs text-[var(--rz-muted)]">Catalog-declared product specifications. Photograph is illustrative, not a verified product image.</p>
    <h3 className="mb-3 mt-7 text-xl">Specifications that matter</h3><table className="w-full text-sm"><tbody>{Object.entries(p.specs).map(([k, v]) => <tr key={k} className="border-b border-[var(--rz-border)]"><th className="py-3 pr-4 text-left font-medium">{k}{(() => { const hint = glossaryFor(k, v); return hint ? <span tabIndex={0} role="note" aria-label={`${hint.term}: ${hint.meaning}`} title={`${hint.term}: ${hint.meaning}`} className="ml-1 cursor-help text-xs text-[var(--rz-orange)]">ⓘ</span> : null })()}</th><td className="py-3">{v}</td></tr>)}</tbody></table>
    <div className="my-6 grid gap-3 md:grid-cols-2"><section className="rounded-xl border border-[var(--rz-border)] p-4"><h3 className="font-semibold">Delivery estimate</h3><p className="mt-2 text-xs leading-5 text-[var(--rz-muted)]">No verified delivery estimate is available for this product yet. Delivery options are shown only after a fulfillment service is connected.</p></section><section className="rounded-xl border border-[var(--rz-border)] p-4"><h3 className="font-semibold">Customer reviews</h3>{productReviews.length ? <><div className="mt-3 flex items-end gap-2"><strong className="text-3xl">{averageRating.toFixed(1)}</strong><span className="pb-1 text-xs text-[var(--rz-muted)]">/ 5 · {productReviews.length} reviews</span></div><div className="mt-3 space-y-2">{ratingBreakdown.map(item=><div key={item.rating} className="flex items-center gap-2 text-[10px]"><span className="w-5">{item.rating}★</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--rz-border)]"><div className="h-full rounded-full bg-[var(--rz-yellow)]" style={{width:`${item.count/productReviews.length*100}%`}}/></div><span className="w-4 text-right">{item.count}</span></div>)}</div></> : <p className="mt-2 text-xs leading-5 text-[var(--rz-muted)]">No reviews are available for this product.</p>}</section></div>
    {productReviews.length > 0 && <section className="my-6"><div className="mb-3 flex items-center justify-between"><h3 className="text-xl">Recent reviews</h3><span className="text-xs text-[var(--rz-muted)]">{productReviews.length} records</span></div><div className="space-y-3">{productReviews.map(review=><article key={review.id} className="rounded-xl border border-[var(--rz-border)] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{review.title}</strong><span className="text-xs text-[var(--rz-yellow)]">{"★".repeat(review.rating)}{"☆".repeat(5-review.rating)}</span></div><p className="mt-2 text-sm leading-6">{review.body}</p><p className="mt-2 text-[10px] text-[var(--rz-muted)]">{review.customer} · {new Date(review.createdAt).toLocaleDateString()}</p></article>)}</div></section>}
    <section className="my-6"><h3 className="mb-3 text-xl">Questions & answers</h3><EmptyState title="No product questions yet" description="Customer Q&A will appear here when the review and Q&A service is connected."/></section>
    {publishedBundles.filter(item=>item.items.some(line=>line.productId===p.id)).length>0 && <section className="my-6"><h3 className="mb-3 text-xl">Published store bundles with this product</h3><div className="grid gap-3 md:grid-cols-2">{publishedBundles.filter(item=>item.items.some(line=>line.productId===p.id)).map(item=><article key={item.id??item.name} className="rounded-xl border border-[var(--rz-border)] p-4"><h4 className="font-semibold">{item.name}</h4><ul className="mt-2 space-y-1 text-xs text-[var(--rz-muted)]">{item.items.map(line=><li key={line.productId}>{line.qty} × {products.find(product=>product.id===line.productId)?.name??line.productId}</li>)}</ul><p className="mt-3 text-[10px] text-[var(--rz-muted)]">Published bundle · current quote is checked when added to cart.</p></article>)}</div></section>}
    <PriceHistoryCard id={p.id} priceCents={p.priceCents} />
    <FitChecker product={p} products={products} />
    <form onSubmit={e => { e.preventDefault(); if (!question.trim()) return; onAskAI(p, question.trim()); onClose() }} className="rounded-xl border border-[var(--rz-border)] p-5"><label htmlFor="product-question" className="block text-lg">Ask AI about this product</label><div className="mt-3 flex gap-2"><input id="product-question" value={question} onChange={e => setQuestion(e.target.value)} placeholder="What is the battery life?" className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--rz-border)] px-3 text-sm" /><Button disabled={!question.trim()}>Ask AI</Button></div><p className="mt-2 text-xs text-[var(--rz-muted)]">Questions are answered in AI Mode using available catalog facts.</p></form>
    {upgrades.length > 0 && <section className="mt-7"><h3 className="mb-1 text-xl">Upgrade options</h3><p className="mb-3 text-xs text-[var(--rz-muted)]">Same type of product, higher price. Differences come from recorded catalog fields only.</p><div className="grid gap-3 md:grid-cols-3">{upgrades.map(item => <button key={item.product.id} onClick={() => { onOpen(item.product) }} className="rounded-xl border border-[var(--rz-border)] p-3 text-left"><span className="block text-sm font-medium">{item.product.name}</span><span className="mt-1 block text-sm text-[var(--rz-muted)]">{money(item.product.priceCents)} · +{money(item.priceDeltaCents)}</span><span className="mt-2 block text-xs text-[var(--rz-muted)]">{item.extraSpecKeys.length ? `Also records: ${item.extraSpecKeys.slice(0, 3).join(", ")}` : item.strengths.join(" · ") || "No extra recorded fields"}</span></button>)}</div></section>}
    {[["Complementary products", complements], ["Alternatives", alternatives]].map(([title, list]) => <section key={title as string} className="mt-7"><h3 className="mb-3 text-xl">{title as string}</h3>{!(list as PublicProduct[]).length && <p className="text-sm text-[var(--rz-muted)]">No recorded matches in the catalog.</p>}<div className="grid gap-3 md:grid-cols-3">{(list as PublicProduct[]).slice(0, 3).map(i => <button key={i.id} onClick={() => { onOpen(i) }} className="rounded-xl border border-[var(--rz-border)] p-3 text-left"><Photo src={i.imageUrl} alt={i.name} fallbackSrc={productFallback(i.category)} className="mb-3 aspect-video w-full rounded-lg" /><span className="block text-sm font-medium">{i.name}</span><span className="mt-1 block text-sm text-[var(--rz-muted)]">{money(i.priceCents)} ↗</span></button>)}</div></section>)}
    <section className="mt-6"><h3 className="text-sm font-semibold">About this product</h3><p className="mt-2 max-w-prose text-sm leading-6 text-[var(--rz-muted)]">{describe(p)}</p></section>
    <Community productId={p.id} />
    <div className="sticky bottom-[-1.5rem] z-20 -mx-6 mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rz-border)] bg-[var(--rz-surface)]/95 px-6 py-4 backdrop-blur md:-mx-9 md:px-9"><div><p className="text-xs text-[var(--rz-muted)]">Current listed price</p><p className="text-lg font-semibold">{money(p.priceCents)}</p></div><div className="flex flex-wrap gap-2">{onToggleWatch && <button type="button" aria-pressed={watching} onClick={() => onToggleWatch(p.id)} className="min-h-11 rounded-xl border border-[var(--rz-border)] px-4 text-sm">{watching ? "Alert on ✓" : p.stock > 0 ? "Alert me on a price drop" : "Alert me when in stock"}</button>}{onUseInPlan && <button type="button" onClick={() => onUseInPlan(p.id)} className="min-h-11 rounded-xl border border-[var(--rz-orange)] px-4 text-sm font-semibold text-[var(--rz-orange)]">Use in my setup</button>}<Button disabled={p.stock < 1 || cartPending} onClick={() => onAddToCart(p.id)}>Add to bag →</Button></div></div>
  </Modal>
    {zoomOpen && <Modal title={`${p.name} · enlarged image`} onClose={()=>setZoomOpen(false)}><Photo src={p.imageUrl} alt={`${p.name}, enlarged representative product photography`} fallbackSrc={productFallback(p.category)} className="mx-auto aspect-square max-h-[70vh] w-full max-w-2xl rounded-xl"/><p className="mt-3 text-xs text-[var(--rz-muted)]">One catalog image is available for this product. Photography is illustrative unless verified separately.</p></Modal>}
  </>
}
