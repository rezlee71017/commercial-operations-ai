import { useEffect, useMemo, useState } from "react"
import type { PublicProduct } from "../../types"
import { compatibility, money, getComparisonSummary } from "../../data/api"
import { Button, Modal, Photo } from "../shared/UI"

export function CompareView({ products, onClose, onAddToCart, cartPending = false }: {
  products: PublicProduct[]
  onClose: () => void
  onAddToCart: (id: string) => void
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

  const comparableBest = (key: string): string | null => {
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
  const sameKind = orderedProducts.length > 0 && orderedProducts.every(product => product.kind === orderedProducts[0].kind)
  if (orderedProducts.length < 2 || orderedProducts.length > 4 || !sameKind) {
    return <Modal title="Comparison unavailable" onClose={onClose}>
      <div className="py-8 text-center"><p className="text-sm text-slate-600">Select two to four products of the same type. Removed or unavailable products are excluded automatically.</p><Button className="mt-5" onClick={onClose}>Return to products</Button></div>
    </Modal>
  }

  const comparableRows = keys.filter(key => !differences || new Set(orderedProducts.map(product => product.specs[key] ?? "Not recorded")).size > 1)
  return <Modal title={`Compare ${orderedProducts[0].kind.toLowerCase()}`} onClose={onClose}>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-slate-600">Same-type comparison · {orderedProducts.every(product => product.isSynthetic) ? "Synthetic demo specifications" : "Catalog-declared specifications"}; not independently verified testing.</p>
      <button aria-pressed={differences} onClick={() => setDifferences(value => !value)} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm">{differences ? "Show all specifications" : "Show only differences"}</button>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead><tr>
          <th className="w-36 p-3 text-slate-600">Your shortlist</th>
          {orderedProducts.map(product => <th key={product.id} className="min-w-44 p-3 align-top">
            <Photo src={product.imageUrl} alt={product.name} className="mb-3 aspect-[1.3] w-full rounded-xl" />
            <span className="block text-xs font-normal text-slate-600">{product.brand}</span>
            <span className="mt-1 block text-base">{product.name}</span>
            <span className="my-2 block">{money(product.priceCents)}</span>
            <span className="block text-xs font-normal text-orange-800">{cheapest !== null && product.priceCents === cheapest ? "Lowest price" : cheapest !== null ? `${money(summary?.priceDeltaCentsByProductId[product.id] ?? 0)} more` : "Price unavailable"}</span>
            <button type="button" onClick={() => setPinnedId(current => current === product.id ? null : product.id)} aria-pressed={pinnedId === product.id} className="mt-3 min-h-9 rounded-lg border border-slate-300 px-3 text-xs">{pinnedId === product.id ? "✓ Pinned first" : "Pin product"}</button>
          </th>)}
        </tr></thead>
        <tbody>
          <tr className="border-t border-slate-200 bg-emerald-50/70"><th className="p-3 font-medium">Price</th>{orderedProducts.map(product => <td key={product.id} className={`p-3 ${cheapest !== null && product.priceCents === cheapest ? "font-semibold text-emerald-800" : ""}`}>{money(product.priceCents)}{cheapest !== null && product.priceCents === cheapest && <span className="mt-1 block text-xs">Best listed price</span>}</td>)}</tr>
          {comparableRows.map(key => {
            const bestId = comparableBest(key)
            return <tr key={key} className="border-t border-slate-200"><th className="p-3 font-medium">{key}</th>{orderedProducts.map(product => <td key={product.id} className={`p-3 ${bestId === product.id ? "bg-emerald-50/70 font-semibold text-emerald-800" : ""}`}>{product.specs[key] ?? "Not recorded"}{bestId === product.id && <span className="mt-1 block text-xs">Best recorded value</span>}</td>)}</tr>
          })}
          <tr className="border-t border-slate-200"><th className="p-3 font-medium">Advantages</th>{orderedProducts.map(product => <td key={product.id} className="p-3 align-top">{product.strengths.join(" · ")}</td>)}</tr>
          <tr className="border-t border-slate-200"><th className="p-3 font-medium">Trade-off</th>{orderedProducts.map(product => <td key={product.id} className="p-3 align-top">{product.limitation}</td>)}</tr>
          <tr className="border-t border-slate-200"><th className="p-3 font-medium">Availability</th>{orderedProducts.map(product => <td key={product.id} className="p-3">{product.stock > 0 ? `${product.stock} in stock${product.isSynthetic ? " (synthetic demo)" : ""}` : "Out of stock"}<Button disabled={!product.stock || cartPending} onClick={() => onAddToCart(product.id)} className="mt-3">Add to bag</Button></td>)}</tr>
        </tbody>
      </table>
    </div>
    <div className="mt-6 rounded-xl border border-orange-200 bg-orange-50 p-5"><h3 className="font-semibold">The Rezalee take</h3><p className="mt-2 text-sm leading-6">{cheapest !== null ? `The lowest listed price is ${money(cheapest)} (${orderedProducts.find(product => product.id === summary?.lowestProductId)?.name}). ` : "Price comparison is unavailable. "}{orderedProducts[0]?.kind === "Headphones" ? "For focus, look for ANC; passive isolation is not active cancellation. Longer battery life may come with more weight. Microphone quality has not been independently tested." : "Only numeric specifications with matching units and a known comparison direction are highlighted. Unrecorded values remain unknown."}</p></div>
  </Modal>
}
export function ProductDetail({ product: p, products, onClose, onAddToCart, onOpen, onAskAI, cartPending = false }: {
  product: PublicProduct
  products: PublicProduct[]
  onClose: () => void
  onAddToCart: (id: string) => void
  onOpen: (p: PublicProduct) => void
  onAskAI: (product: PublicProduct) => void
  cartPending?: boolean
}) {
  const [device, setDevice] = useState("")
  const [question, setQuestion] = useState("")
  const [answer, setAnswer] = useState("")
  const target = products.find(p => p.id === device)
  const matched = target ? compatibility(p, target) : false
  const alternatives = products.filter(i => i.id !== p.id && i.kind === p.kind && i.stock > 0)
  const complements = products.filter(i => p.complementaryWith.includes(i.id) && i.stock > 0)
  return <Modal title={p.name} onClose={onClose}><div className="grid gap-6 md:grid-cols-2"><figure className="m-0" tabIndex={0} role="group" aria-label={`Product image gallery for ${p.name}`}><Photo src={p.imageUrl} alt={`${p.name} by ${p.brand}, representative ${p.kind.toLowerCase()} photography`} className="aspect-square w-full rounded-2xl" /><figcaption className="sr-only">{p.name} · illustrative product image</figcaption></figure><div><p className="text-xs tracking-wider text-orange-800">{p.brand} / {p.kind}</p><p className="my-4 text-3xl font-semibold">{money(p.priceCents)}</p><p className="text-sm text-emerald-800">{p.stock ? `${p.stock} available${p.isSynthetic ? " in this synthetic demo" : ""}` : "Currently out of stock"}</p><ul className="my-5 space-y-2 text-sm">{p.strengths.map(s => <li key={s}>✓ {s}</li>)}</ul><p className="mb-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Know the trade-off: {p.limitation}</p><div className="flex flex-wrap gap-2"><Button disabled={!p.stock || cartPending} onClick={() => onAddToCart(p.id)}>Add to bag →</Button><button type="button" className="min-h-11 rounded-xl border border-[#b9cbc0] px-4 py-3 text-sm font-semibold text-[#073b33]" onClick={() => onAskAI(p)}>Ask AI about this product</button></div></div></div>
    <p className="my-4 text-xs text-slate-600">{p.isSynthetic ? "Synthetic demo model and specifications." : "Catalog-declared product specifications."} Photograph is illustrative, not a verified product image.</p>
    <h3 className="mb-3 mt-7 text-xl">Specifications that matter</h3><table className="w-full text-sm"><tbody>{Object.entries(p.specs).map(([k, v]) => <tr key={k} className="border-b border-slate-200"><th className="py-3 pr-4 text-left font-medium">{k}</th><td className="py-3">{v}</td></tr>)}</tbody></table>
    <section className="my-6 rounded-xl border border-orange-200 bg-orange-50 p-5"><h3 className="text-xl">Will they work together?</h3><select aria-label="Product to check compatibility" value={device} onChange={e => setDevice(e.target.value)} className="my-4 min-h-11 w-full rounded-lg border border-orange-200 bg-white px-3 text-sm"><option value="">Choose another product</option>{products.filter(i => i.id !== p.id).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select>{target && <p role="status" className="text-sm">{matched ? "✓ Confirmed in recorded catalog compatibility data." : "Not confirmed. No explicit relationship is recorded; do not assume compatibility."} Always check your host requirements and connectors.</p>}</section>
    <form onSubmit={e => {
      e.preventDefault()
      const entry = Object.entries(p.specs).find(([k]) => question.toLowerCase().split(/\s+/).some(word => word.length > 2 && k.toLowerCase().includes(word)))
      setAnswer(entry ? `${entry[0]}: ${entry[1]}. Source: declared catalog specification.` : "This information is not recorded. I cannot verify it from this catalog.")
    }} className="rounded-xl border border-slate-200 p-5"><label htmlFor="product-question" className="block text-lg">Ask about this product</label><div className="mt-3 flex gap-2"><input id="product-question" value={question} onChange={e => setQuestion(e.target.value)} placeholder="What is the battery life?" className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm" /><Button disabled={!question.trim()}>Ask</Button></div>{answer && <p role="status" className="mt-4 text-sm text-slate-600">{answer}</p>}</form>
    {[["Complementary products", complements], ["In-stock alternatives", alternatives]].map(([title, list]) => <section key={title as string} className="mt-7"><h3 className="mb-3 text-xl">{title as string}</h3>{!(list as PublicProduct[]).length && <p className="text-sm text-slate-600">No recorded matches in the catalog.</p>}<div className="grid gap-3 md:grid-cols-3">{(list as PublicProduct[]).slice(0, 3).map(i => <button key={i.id} onClick={() => { setDevice(""); setAnswer(""); onOpen(i) }} className="rounded-xl border border-slate-200 p-3 text-left"><Photo src={i.imageUrl} alt={i.name} className="mb-3 aspect-video w-full rounded-lg" /><span className="block text-sm font-medium">{i.name}</span><span className="mt-1 block text-sm text-slate-600">{money(i.priceCents)} ↗</span></button>)}</div></section>)}
  </Modal>
}
