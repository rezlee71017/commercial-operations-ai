import { useEffect, useState } from "react"
import type { MerchantProduct } from "../../types"
import { money } from "../../data/api"
import { BULK_TIERS, bulkEstimate } from "../../data/bulk-quote"
import { quoteRequestsRepository, type LocalQuoteRequest } from "../../data/local-commerce"
import { Button, Modal } from "../shared/UI"

const stamp = () => { const now = Date.now(); return { id: `quote-${now}`, createdAt: new Date(now).toISOString() } }
const field = "min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"

export function BulkPriceDialog({ products, initialIds, onClose }: { products: MerchantProduct[]; initialIds: string[]; onClose: () => void }) {
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(initialIds.filter(id => products.some(p => p.id === id)).map(id => [id, 5])))
  const [search, setSearch] = useState("")
  const [name, setName] = useState("")
  const [contact, setContact] = useState("")
  const [notes, setNotes] = useState("")
  const [target, setTarget] = useState("")
  const [requests, setRequests] = useState<LocalQuoteRequest[]>(() => quoteRequestsRepository.list())
  const [sent, setSent] = useState(false)
  useEffect(() => {
    const refresh = () => setRequests(quoteRequestsRepository.list())
    window.addEventListener("rezalee:data-change", refresh); window.addEventListener("storage", refresh)
    return () => { window.removeEventListener("rezalee:data-change", refresh); window.removeEventListener("storage", refresh) }
  }, [])

  const lines = Object.entries(qty).flatMap(([id, n]) => { const product = products.find(p => p.id === id); return product ? [{ product, qty: n }] : [] })
  const estimate = bulkEstimate(lines)
  const matches = search.trim() ? products.filter(p => !(p.id in qty) && `${p.name} ${p.brand} ${p.kind}`.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 5) : []
  const save = (next: LocalQuoteRequest[]) => { quoteRequestsRepository.save(next); setRequests(next) }
  const send = (event: React.FormEvent) => {
    event.preventDefault()
    if (!lines.length) return
    save([{ ...stamp(), customerName: name.trim(), contact: contact.trim(), productIds: lines.map(l => l.product.id), quantities: qty, notes: notes.trim(), targetPct: Number(target) > 0 ? Math.min(90, Number(target)) : undefined, status: "submitted", isSynthetic: false }, ...quoteRequestsRepository.list()])
    setSent(true); setQty({}); setNotes(""); setTarget("")
  }

  return <Modal title="Bulk price" onClose={onClose}>
    <p className="text-sm text-[var(--rz-muted)]">Volume pricing for teams and classes. The estimate updates as you type; the seller can then send you an offer. Demo: stays in this browser.</p>
    <div className="mt-3 flex flex-wrap gap-2">{BULK_TIERS.map(t => <span key={t.minUnits} className={`rounded-full border px-3 py-1 text-xs ${estimate.pct === t.pct ? "border-[var(--rz-green)] bg-[var(--rz-green-soft)] text-[var(--rz-green)]" : "border-[var(--rz-border)] text-[var(--rz-muted)]"}`}>{t.minUnits}+ units · {t.pct}% off</span>)}</div>
    <input aria-label="Add a product" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search a product to add…" className={`mt-4 ${field}`} />
    {matches.map(p => <button key={p.id} type="button" onClick={() => { setQty(current => ({ ...current, [p.id]: 5 })); setSearch(""); setSent(false) }} className="flex min-h-10 w-full justify-between gap-3 border-b border-[var(--rz-border)] px-2 text-left text-xs"><span>{p.name}</span><span>{money(p.priceCents)} +</span></button>)}
    {lines.map(({ product, qty: n }) => <div key={product.id} className="mt-2 flex items-center gap-3 text-xs"><span className="min-w-0 flex-1">{product.name}<span className="block text-[var(--rz-muted)]">{money(product.priceCents)} each</span></span><input type="number" min={1} max={999} aria-label={`Quantity of ${product.name}`} value={n} onChange={e => setQty(current => ({ ...current, [product.id]: Math.max(1, Math.min(999, Math.round(Number(e.target.value)) || 1)) }))} className={`${field} !w-20`} /><button type="button" onClick={() => setQty(current => Object.fromEntries(Object.entries(current).filter(([id]) => id !== product.id)))} className="underline">Remove</button></div>)}
    {lines.length > 0 && <form onSubmit={send} className="mt-4 space-y-3 border-t border-[var(--rz-border)] pt-4">
      <div className="rounded-xl bg-[var(--rz-soft)] p-3 text-sm"><div className="flex justify-between"><span>{estimate.units} units at list price</span><span>{money(estimate.listCents)}</span></div><div className="mt-1 flex justify-between font-semibold"><span>Volume estimate ({estimate.pct}% off)</span><span>{money(estimate.totalCents)}</span></div>{estimate.next && <p className="mt-1 text-xs text-[var(--rz-muted)]">Add {estimate.next.unitsAway} more units for {estimate.next.pct}% off.</p>}</div>
      <div className="grid gap-2 sm:grid-cols-2"><input required aria-label="Name" placeholder="Name" value={name} onChange={e => setName(e.target.value)} className={field} /><input required aria-label="Email or phone" placeholder="Email or phone" value={contact} onChange={e => setContact(e.target.value)} className={field} /><input type="number" min={0} max={90} aria-label="Discount you are hoping for" placeholder="Hoped-for discount % (optional)" value={target} onChange={e => setTarget(e.target.value)} className={field} /><input aria-label="Requirements" placeholder="Delivery window, needs…" value={notes} onChange={e => setNotes(e.target.value)} className={field} /></div>
      <Button block disabled={!name.trim() || !contact.trim()}>Ask the seller for an offer</Button>
    </form>}
    {sent && <p role="status" className="mt-3 text-sm text-[var(--rz-green)]">Sent. The seller answers under Sell → Orders → Quote requests.</p>}
    {requests.length > 0 && <section className="mt-5 border-t border-[var(--rz-border)] pt-4"><h3 className="text-sm font-semibold">Your requests</h3>{requests.slice(0, 5).map(r => {
      const rows = r.productIds.flatMap(id => { const product = products.find(p => p.id === id); return product ? [{ product, qty: r.quantities[id] ?? 1 }] : [] })
      const list = bulkEstimate(rows).listCents
      const answer = (status: "accepted" | "declined") => save(requests.map(x => x.id === r.id ? { ...x, status } : x))
      return <div key={r.id} className="mt-2 rounded-xl border border-[var(--rz-border)] p-3 text-xs"><div className="flex justify-between gap-2"><span>{rows.map(l => `${l.qty} × ${l.product.name}`).join(", ")}</span><strong className="capitalize">{r.status}</strong></div>{r.offerPct !== undefined && <p className="mt-2">Offer: {r.offerPct}% off · {money(Math.round(list * (100 - r.offerPct) / 100))}{r.sellerNote ? ` · “${r.sellerNote}”` : ""}</p>}{r.status === "quoted" && <div className="mt-2 flex gap-3"><button type="button" onClick={() => answer("accepted")} className="font-semibold underline">Accept offer</button><button type="button" onClick={() => answer("declined")} className="underline">Decline</button></div>}{r.status === "accepted" && <p className="mt-1 text-[var(--rz-muted)]">Acceptance recorded. Demo checkout does not apply offer prices yet.</p>}</div>
    })}</section>}
  </Modal>
}
