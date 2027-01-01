import { useEffect, useMemo, useState } from "react"
import { withOperatorToken } from "@/core/operator-auth-client"
import type { MerchantProduct } from "../../types"
import { money } from "../../data/api"
import { nextBestProducts, playbook, simulatedCustomers, type CustomerRow, type Segment } from "../../data/crm"
import { sampleOrders } from "../../data/simulate"
import { Modal } from "../shared/UI"

type Note = { customerId: string; note: string; followUpOn: string; done: boolean }
const box = "rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4"
const field = "min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"
const muted = "text-xs text-[var(--rz-muted)]"
const sorts = { spent: "Highest spend", recent: "Most recent", orders: "Most orders", quiet: "Longest silent" } as const

export default function CustomerDirectory({ products, operatorToken }: { products: MerchantProduct[]; operatorToken: string }) {
  const [now] = useState(() => Date.now())
  const rows = useMemo(() => simulatedCustomers(sampleOrders(products, now), now), [products, now])
  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products])
  const [query, setQuery] = useState("")
  const [segment, setSegment] = useState<Segment | "All">("All")
  const [sort, setSort] = useState<keyof typeof sorts>("spent")
  const [count, setCount] = useState(20)
  const [openId, setOpenId] = useState("")
  const [notes, setNotes] = useState<Record<string, Note>>({})
  const [status, setStatus] = useState("")
  useEffect(() => {
    let active = true
    fetch("/api/operator/crm-notes", { headers: withOperatorToken({}, operatorToken), cache: "no-store" })
      .then(r => (r.ok ? r.json() : null)).then(body => { if (active && body?.notes) setNotes(body.notes) }).catch(() => undefined)
    return () => { active = false }
  }, [operatorToken])

  const save = async (note: Note) => {
    const response = await fetch("/api/operator/crm-notes", { method: "PUT", headers: withOperatorToken({ "Content-Type": "application/json" }, operatorToken), body: JSON.stringify(note) }).catch(() => null)
    const body = await response?.json().catch(() => null)
    if (!response?.ok) { setStatus(body?.error ?? "Could not save."); return }
    setNotes(body.notes); setStatus("Saved.")
  }

  const topProduct = (row: CustomerRow) => byId.get(Object.entries(row.bought).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "")?.name ?? "—"
  const list = rows
    .filter(r => (segment === "All" || r.segment === segment) && `${r.id} ${Object.keys(r.bought).map(id => byId.get(id)?.name ?? "").join(" ")}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => sort === "spent" ? b.spentCents - a.spentCents : sort === "orders" ? b.orders - a.orders : sort === "recent" ? a.recencyDays - b.recencyDays : b.recencyDays - a.recencyDays)
  const followUps = Object.values(notes).filter(n => n.followUpOn && !n.done).sort((a, b) => a.followUpOn.localeCompare(b.followUpOn))
  const today = new Date(now).toLocaleDateString("en-CA")
  const open = rows.find(r => r.id === openId)

  const exportCsv = () => {
    const csv = ["customer,segment,orders,spent_usd,days_since_order,follow_up", ...list.map(r => [r.id, r.segment, r.orders, (r.spentCents / 100).toFixed(2), r.recencyDays, notes[r.id]?.followUpOn ?? ""].join(","))].join("\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
    const a = document.createElement("a"); a.href = url; a.download = "rezalee-customers.csv"; a.click(); URL.revokeObjectURL(url)
  }

  return <section className="space-y-4">
    <p className={muted}>Customers are simulated from sample orders; no real customer data is collected. Your notes and follow-up dates are saved in the store database.</p>
    <div className="grid gap-3 sm:grid-cols-4">{[["Customers", String(rows.length)], ["Repeat buyers", `${Math.round(100 * rows.filter(r => r.orders > 1).length / Math.max(1, rows.length))}%`], ["Average spend", money(Math.round(rows.reduce((s, r) => s + r.spentCents, 0) / Math.max(1, rows.length)))], ["Open follow-ups", String(followUps.length)]].map(([label, value]) => <div key={label} className={box}><p className={muted}>{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p></div>)}</div>
    {followUps.length > 0 && <div className={box}><h3 className="font-semibold">Follow-ups</h3><ul className="mt-2 space-y-1 text-sm">{followUps.slice(0, 8).map(n => <li key={n.customerId} className="flex flex-wrap items-center gap-2 border-t border-[var(--rz-border)] py-1"><button type="button" onClick={() => setOpenId(n.customerId)} className="min-h-9 underline">{n.customerId}</button><span className={n.followUpOn <= today ? "font-semibold text-[var(--rz-danger)]" : muted}>{n.followUpOn}{n.followUpOn <= today ? " · due" : ""}</span><span className="min-w-0 flex-1 truncate">{n.note}</span><button type="button" onClick={() => void save({ ...n, done: true })} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Done</button></li>)}</ul></div>}
    <div className="flex flex-wrap gap-2">
      <input aria-label="Search customers" value={query} onChange={e => { setQuery(e.target.value); setCount(20) }} placeholder="Search id or bought product" className={`${field} min-w-0 flex-1`} />
      <select aria-label="Segment" value={segment} onChange={e => { setSegment(e.target.value as Segment | "All"); setCount(20) }} className={field}><option value="All">All segments</option>{(Object.keys(playbook) as Segment[]).map(s => <option key={s}>{s}</option>)}</select>
      <select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value as keyof typeof sorts)} className={field}>{Object.entries(sorts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
      <button type="button" onClick={exportCsv} className={field}>Export CSV</button>
    </div>
    <div className={`${box} overflow-x-auto`}><table className="w-full min-w-[600px] text-left text-sm"><thead className={muted}><tr><th className="py-2">Customer</th><th>Segment</th><th>Orders</th><th>Spent</th><th>Days silent</th><th>Buys most</th></tr></thead><tbody>
      {list.slice(0, count).map(r => <tr key={r.id} className="border-t border-[var(--rz-border)]"><td><button type="button" onClick={() => { setStatus(""); setOpenId(r.id) }} className="min-h-9 font-medium text-[var(--rz-orange)] underline">{r.id}</button>{notes[r.id] ? " ✎" : ""}</td><td>{r.segment}</td><td>{r.orders}</td><td>{money(r.spentCents)}</td><td>{r.recencyDays}</td><td className="text-xs">{topProduct(r)}</td></tr>)}
    </tbody></table>{!list.length && <p className="py-3 text-sm">No customer matches.</p>}</div>
    {list.length > count && <button type="button" onClick={() => setCount(c => c + 20)} className={field}>Show more ({list.length - count} left)</button>}
    {open && <Profile key={open.id} row={open} byId={byId} next={nextBestProducts(open, products)} note={notes[open.id] ?? { customerId: open.id, note: "", followUpOn: "", done: false }} status={status} onSave={save} onClose={() => setOpenId("")} />}
  </section>
}

function Profile({ row, byId, next, note, status, onSave, onClose }: { row: CustomerRow; byId: Map<string, MerchantProduct>; next: MerchantProduct[]; note: Note; status: string; onSave: (note: Note) => Promise<void>; onClose: () => void }) {
  const [draft, setDraft] = useState(note)
  const categories = Object.entries(row.bought).reduce<Record<string, number>>((all, [id, qty]) => { const name = byId.get(id)?.category ?? "Other"; all[name] = (all[name] ?? 0) + qty; return all }, {})
  const units = Object.values(categories).reduce((a, b) => a + b, 0)
  return <Modal title={`Customer ${row.id} · ${row.segment}`} onClose={onClose}>
    <div className="space-y-4 text-sm">
      <p>{row.orders} orders · {money(row.spentCents)} spent · average {money(Math.round(row.spentCents / row.orders))} · last order {row.recencyDays} days ago</p>
      <p className="rounded-xl bg-[var(--rz-soft)] p-3">{playbook[row.segment].action}</p>
      <div><h3 className="font-semibold">What they buy</h3>{Object.entries(categories).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, qty]) => <div key={name} className="mt-1"><div className="flex justify-between text-xs"><span>{name}</span><span>{Math.round(100 * qty / units)}%</span></div><div className="h-2 rounded bg-[var(--rz-soft)]"><div className="h-2 rounded bg-[var(--rz-green)]" style={{ width: `${100 * qty / units}%` }} /></div></div>)}</div>
      <div><h3 className="font-semibold">Suggest next</h3>{next.length ? <ul className="mt-1 space-y-1">{next.map(p => <li key={p.id} className="flex justify-between gap-3"><span>{p.name}</span><span>{money(p.priceCents)}</span></li>)}</ul> : <p className={muted}>Nothing linked to their purchases is in stock.</p>}</div>
      <div><h3 className="font-semibold">Recent orders</h3><ul className="mt-1 space-y-1">{row.history.slice(0, 5).map((order, i) => <li key={i} className="flex justify-between gap-3 border-t border-[var(--rz-border)] py-1 text-xs"><span>{new Date(order.at).toLocaleDateString()} · {order.items.map(item => `${item.qty} × ${byId.get(item.productId)?.name ?? item.productId}`).join(", ")}</span><strong>{money(order.totalCents)}</strong></li>)}</ul></div>
      <label className="block">Note<textarea value={draft.note} maxLength={1000} onChange={e => setDraft({ ...draft, note: e.target.value })} className="mt-1 min-h-20 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3" /></label>
      <label className="flex flex-wrap items-center gap-2">Follow up on <input type="date" value={draft.followUpOn} onChange={e => setDraft({ ...draft, followUpOn: e.target.value })} className={field} /></label>
      <div className="flex items-center gap-3"><button type="button" onClick={() => void onSave({ ...draft, done: false })} className="min-h-10 rounded-lg bg-[var(--rz-orange-action)] px-4 font-semibold text-[var(--rz-bg)]">Save</button>{status && <span role="status">{status}</span>}</div>
    </div>
  </Modal>
}
