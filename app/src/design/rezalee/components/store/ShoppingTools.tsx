import { useEffect, useMemo, useState } from "react"
import type { PublicProduct } from "../../types"
import { compatibility, money, getComparisonSummary } from "../../data/api"
import { Button, Modal, Photo } from "../shared/UI"

export function CompareView({ products, onClose, onAddToCart, onAskAI, cartPending = false }: {
  products: PublicProduct[]
  onClose: () => void
  onAddToCart: (id: string) => void
  onAskAI: () => void
  cartPending?: boolean
}) {
  const [differences, setDifferences] = useState(false)
  const [pinnedId, setPinnedId] = useState<string | null>(null)
  const validProducts = products.filter(product => Boolean(product.id && product.kind))
  const orderedProducts = [...validProducts].sort((a, b) => a.id === pinnedId ? -1 : b.id === pinnedId ? 1 : 0)
  const keys = Array.from(new Set(orderedProducts.flatMap(product => Object.keys(product.specs))))
  const productsKey = useMemo(() => JSON.stringify(products.map(product => [product.id, product.priceCents])), [products])
  const [summaryState, setSummaryState] = useState<{ key: string; value: Awaited<ReturnType<typeof getComparisonSummary>> } | null>(null)
  useEffect(() => {
    let active = true
    getComparisonSummary(products).then(result => { if (active) setSummaryState({ key: productsKey, value: result }) })
    return () => { active = false }
  }, [products, productsKey])
  const summary = summaryState?.key === productsKey ? summaryState.value : null

  const sameKind = orderedProducts.length > 0 && orderedProducts.every(product => product.kind === orderedProducts[0].kind)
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

  const comparableRows = keys.filter(key => !differences || new Set(orderedProducts.map(product => product.specs[key] ?? "Not recorded")).size > 1)
  return <Modal title="Compare products" onClose={onClose}>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-[var(--rz-muted)]">Cross-category comparison is supported. Unrecorded or category-specific fields are shown as “Not recorded”; numeric best-value highlights are limited to same-type comparisons.</p>
      <button aria-pressed={differences} onClick={() => setDifferences(value => !value)} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">{differences ? "Show all specifications" : "Show only differences"}</button>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead><tr>
          <th className="w-36 p-3 text-[var(--rz-muted)]">Your shortlist</th>
          {orderedProducts.map(product => <th key={product.id} className="min-w-44 p-3 align-top">
            <Photo src={product.imageUrl} alt={product.name} className="mb-3 aspect-[1.3] w-full rounded-xl" />
            <span className="block text-xs font-normal text-[var(--rz-muted)]">{product.brand}</span>
            <span className="mt-1 block text-base">{product.name}</span>
            <span className="my-2 block">{money(product.priceCents)}</span>
            <span className="block text-xs font-normal text-[var(--rz-orange)]">{cheapest !== null && product.priceCents === cheapest ? "Lowest price" : cheapest !== null ? `${money(summary?.priceDeltaCentsByProductId[product.id] ?? 0)} more` : "Price unavailable"}</span>
            <button type="button" onClick={() => setPinnedId(current => current === product.id ? null : product.id)} aria-pressed={pinnedId === product.id} className="mt-3 min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">{pinnedId === product.id ? "✓ Pinned first" : "Pin product"}</button>
          </th>)}
        </tr></thead>
        <tbody>
          <tr className="border-t border-[var(--rz-border)]"><th className="p-3 font-medium">Category</th>{orderedProducts.map(product => <td key={product.id} className="p-3">{product.category}</td>)}</tr>
          <tr className="border-t border-[var(--rz-border)]"><th className="p-3 font-medium">Product type</th>{orderedProducts.map(product => <td key={product.id} className="p-3">{product.kind}</td>)}</tr>
          <tr className="border-t border-[var(--rz-border)] bg-[var(--rz-green-soft)]/70"><th className="p-3 font-medium">Price</th>{orderedProducts.map(product => <td key={product.id} className={`p-3 ${cheapest !== null && product.priceCents === cheapest ? "font-semibold text-[var(--rz-success)]" : ""}`}>{money(product.priceCents)}{cheapest !== null && product.priceCents === cheapest && <span className="mt-1 block text-xs">Best listed price</span>}</td>)}</tr>
          {comparableRows.map(key => {
            const bestId = comparableBest(key)
            const presentCount = orderedProducts.filter(product => Boolean(product.specs[key])).length
            return <tr key={key} className="border-t border-[var(--rz-border)]"><th className="p-3 font-medium">{key}{presentCount < orderedProducts.length && <span className="mt-1 block text-[10px] font-normal text-[var(--rz-muted)]">Category-specific</span>}</th>{orderedProducts.map(product => <td key={product.id} className={`p-3 ${bestId === product.id ? "bg-[var(--rz-green-soft)]/70 font-semibold text-[var(--rz-success)]" : ""}`}>{product.specs[key] ?? "Not recorded"}{bestId === product.id && <span className="mt-1 block text-xs">Best recorded value</span>}</td>)}</tr>
          })}
          <tr className="border-t border-[var(--rz-border)]"><th className="p-3 font-medium">Advantages</th>{orderedProducts.map(product => <td key={product.id} className="p-3 align-top">{product.strengths.join(" · ")}</td>)}</tr>
          <tr className="border-t border-[var(--rz-border)]"><th className="p-3 font-medium">Trade-off</th>{orderedProducts.map(product => <td key={product.id} className="p-3 align-top">{product.limitation}</td>)}</tr>
          <tr className="border-t border-[var(--rz-border)]"><th className="p-3 font-medium">Availability</th>{orderedProducts.map(product => <td key={product.id} className="p-3">{product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}<Button disabled={!product.stock || cartPending} onClick={() => onAddToCart(product.id)} className="mt-3">Add to bag</Button></td>)}</tr>
        </tbody>
      </table>
    </div>
    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-orange-soft)] p-5"><div className="min-w-0 flex-1"><h3 className="font-semibold">The Rezalee take</h3><p className="mt-2 text-sm leading-6">{cheapest !== null ? `The lowest listed price is ${money(cheapest)} (${orderedProducts.find(product => product.id === summary?.lowestProductId)?.name}). ` : "Price comparison is unavailable. "}{sameKind && orderedProducts[0]?.kind === "Headphones" ? "For focus, look for ANC; passive isolation is not active cancellation. Longer battery life may come with more weight. Microphone quality has not been independently tested." : "Only numeric specifications with matching units and a known comparison direction are highlighted for same-type products. Unrecorded values remain unknown."}</p></div><Button onClick={onAskAI}>Ask AI about this comparison →</Button></div>
  </Modal>
}
export function ProductDetail({ product: p, products, onClose, onAddToCart, onOpen, onAskAI, cartPending = false }: {
  product: PublicProduct
  products: PublicProduct[]
  onClose: () => void
  onAddToCart: (id: string) => void
  onOpen: (p: PublicProduct) => void
  onAskAI: (product: PublicProduct, question?: string) => void
  cartPending?: boolean
}) {
  const [device, setDevice] = useState("")
  const [question, setQuestion] = useState("")
  const target = products.find(p => p.id === device)
  const matched = target ? compatibility(p, target) : false
  const alternatives = products.filter(i => i.id !== p.id && i.kind === p.kind && i.stock > 0)
  const complements = products.filter(i => p.complementaryWith.includes(i.id) && i.stock > 0)
  return <Modal title={p.name} onClose={onClose}><nav aria-label="Breadcrumb" className="mb-5 text-xs text-[var(--rz-muted)]"><ol className="flex flex-wrap items-center gap-2"><li>Store</li><li aria-hidden="true">/</li><li>{p.category}</li><li aria-hidden="true">/</li><li aria-current="page" className="font-medium text-[var(--rz-text)]">{p.name}</li></ol></nav><div className="grid gap-6 md:grid-cols-2"><figure className="m-0" tabIndex={0} role="group" aria-label={`Product image gallery for ${p.name}`}><Photo src={p.imageUrl} alt={`${p.name} by ${p.brand}, representative ${p.kind.toLowerCase()} photography`} className="aspect-square w-full rounded-2xl" /><figcaption className="sr-only">{p.name} · illustrative product image</figcaption></figure><div><p className="text-xs tracking-wider text-[var(--rz-orange)]">{p.brand} / {p.kind}</p><p className="my-4 text-3xl font-semibold">{money(p.priceCents)}</p><p className="text-sm text-[var(--rz-success)]">{p.stock ? `${p.stock} available` : "Currently out of stock"}</p><ul className="my-5 space-y-2 text-sm">{p.strengths.map(s => <li key={s}>✓ {s}</li>)}</ul><p className="mb-5 rounded-xl bg-[var(--rz-warning-soft)] p-3 text-sm text-[var(--rz-warning)]">Know the trade-off: {p.limitation}</p><div className="flex flex-wrap gap-2"><Button disabled={!p.stock || cartPending} onClick={() => onAddToCart(p.id)}>Add to bag →</Button><button type="button" className="min-h-11 rounded-xl border border-[var(--rz-border)] px-4 py-3 text-sm font-semibold text-[var(--rz-green)]" onClick={() => onAskAI(p)}>Ask AI about this product</button></div></div></div>
    <p className="my-4 text-xs text-[var(--rz-muted)]">Catalog-declared product specifications. Photograph is illustrative, not a verified product image.</p>
    <h3 className="mb-3 mt-7 text-xl">Specifications that matter</h3><table className="w-full text-sm"><tbody>{Object.entries(p.specs).map(([k, v]) => <tr key={k} className="border-b border-[var(--rz-border)]"><th className="py-3 pr-4 text-left font-medium">{k}</th><td className="py-3">{v}</td></tr>)}</tbody></table>
    <section className="my-6 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-orange-soft)] p-5"><h3 className="text-xl">Will they work together?</h3><select aria-label="Product to check compatibility" value={device} onChange={e => setDevice(e.target.value)} className="my-4 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"><option value="">Choose another product</option>{products.filter(i => i.id !== p.id).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select>{target && <p role="status" className="text-sm">{matched ? "✓ Confirmed in recorded catalog compatibility data." : "Not confirmed. No explicit relationship is recorded; do not assume compatibility."} Always check your host requirements and connectors.</p>}</section>
    <form onSubmit={e => { e.preventDefault(); if (!question.trim()) return; onAskAI(p, question.trim()); onClose() }} className="rounded-xl border border-[var(--rz-border)] p-5"><label htmlFor="product-question" className="block text-lg">Ask AI about this product</label><div className="mt-3 flex gap-2"><input id="product-question" value={question} onChange={e => setQuestion(e.target.value)} placeholder="What is the battery life?" className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--rz-border)] px-3 text-sm" /><Button disabled={!question.trim()}>Ask AI</Button></div><p className="mt-2 text-xs text-[var(--rz-muted)]">Questions are answered in AI Mode using available catalog facts.</p></form>
    {[["Complementary products", complements], ["In-stock alternatives", alternatives]].map(([title, list]) => <section key={title as string} className="mt-7"><h3 className="mb-3 text-xl">{title as string}</h3>{!(list as PublicProduct[]).length && <p className="text-sm text-[var(--rz-muted)]">No recorded matches in the catalog.</p>}<div className="grid gap-3 md:grid-cols-3">{(list as PublicProduct[]).slice(0, 3).map(i => <button key={i.id} onClick={() => { setDevice(""); onOpen(i) }} className="rounded-xl border border-[var(--rz-border)] p-3 text-left"><Photo src={i.imageUrl} alt={i.name} className="mb-3 aspect-video w-full rounded-lg" /><span className="block text-sm font-medium">{i.name}</span><span className="mt-1 block text-sm text-[var(--rz-muted)]">{money(i.priceCents)} ↗</span></button>)}</div></section>)}
  </Modal>
}
