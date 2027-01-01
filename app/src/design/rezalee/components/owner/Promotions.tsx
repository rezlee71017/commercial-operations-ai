"use client"

import { useCallback, useEffect, useState } from "react"
import type { MerchantProduct, Rules } from "../../types"
import { maxAllowedDiscount } from "../../../../core/actions"
import type { CampaignResult } from "../../../../core/campaigns"
import { withOperatorToken } from "@/core/operator-auth-client"
import { money } from "../../data/api"
import { Badge, Button, Card, EmptyState, Input } from "../shared/UI"

type Promotion = { id: string; name: string; productIds: string[]; discountPct: number; startsAt: string; endsAt: string; status: "pending" | "approved" | "rejected" | "withdrawn" }

const today = (offset = 0) => { const d = new Date(Date.now() + offset * 86_400_000); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10) }
const stateOf = (p: Promotion) => p.status !== "approved" ? p.status : new Date(p.endsAt) < new Date() ? "ended" : new Date(p.startsAt) > new Date() ? "scheduled" : "live"

export default function Promotions({ products, rules, operatorToken }: { products: MerchantProduct[]; rules: Rules; operatorToken: string }) {
  const [list, setList] = useState<Promotion[]>([])
  const [results, setResults] = useState<CampaignResult[]>([])
  const [name, setName] = useState("")
  const [ids, setIds] = useState<string[]>([])
  const [discount, setDiscount] = useState("10")
  const [start, setStart] = useState(() => today())
  const [end, setEnd] = useState(() => today(14))
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const response = await fetch("/api/operator/promotions", { headers: withOperatorToken({ Accept: "application/json" }, operatorToken), cache: "no-store" }).catch(() => null)
    const body = await response?.json().catch(() => null)
    if (response?.ok && Array.isArray(body?.promotions)) { setList(body.promotions); setResults(Array.isArray(body.results) ? body.results : []) }
    else setNotice(typeof body?.error === "string" ? body.error : "Promotions could not be loaded.")
  }, [operatorToken])

  useEffect(() => { queueMicrotask(() => void load()) }, [load])

  const send = async (payload: Record<string, unknown>, done: string) => {
    if (busy) return false
    setBusy(true)
    const response = await fetch("/api/operator/promotions", { method: "POST", headers: withOperatorToken({ "Content-Type": "application/json" }, operatorToken), body: JSON.stringify(payload) }).catch(() => null)
    const body = await response?.json().catch(() => null)
    setNotice(response?.ok ? done : typeof body?.error === "string" ? body.error : "The change was not saved.")
    await load()
    setBusy(false)
    return Boolean(response?.ok)
  }

  const chosen = products.filter(p => ids.includes(p.id))
  const pct = Number(discount)
  const limit = chosen.length ? Math.min(...chosen.map(p => maxAllowedDiscount(p, rules))) : null
  const valid = name.trim().length > 1 && chosen.length > 0 && Number.isInteger(pct) && pct >= 1 && limit !== null && pct <= limit && !!start && end >= start
  const create = async () => {
    const ok = await send({ action: "create", name: name.trim(), productIds: ids, discountPct: pct, startsAt: new Date(`${start}T00:00:00`).toISOString(), endsAt: new Date(`${end}T23:59:59`).toISOString() }, "Saved. It reaches shoppers after you approve it below.")
    if (ok) { setName(""); setIds([]) }
  }

  return <section className="space-y-5">
    <div><h2 className="text-xl font-semibold">Promotions</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">A discount on chosen products for a set period. The margin rule is checked when you save it and again when you approve it. Once approved it changes prices in the bag and at checkout.</p></div>
    <Card className="p-5">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-sm">Promotion name<Input value={name} onChange={e => setName(e.target.value)} className="mt-2" placeholder="Spring desk sale" /></label>
        <label className="text-sm">Discount (%)<Input type="number" min="1" max="90" value={discount} onChange={e => setDiscount(e.target.value)} className="mt-2" /></label>
        <label className="text-sm">Starts<Input type="date" value={start} onChange={e => setStart(e.target.value)} className="mt-2" /></label>
        <label className="text-sm">Ends<Input type="date" value={end} onChange={e => setEnd(e.target.value)} className="mt-2" /></label>
      </div>
      <label className="mt-4 block text-sm">Products<select multiple value={ids} onChange={e => setIds(Array.from(e.target.selectedOptions).map(o => o.value))} className="mt-2 min-h-40 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3 text-sm">{products.map(p => <option key={p.id} value={p.id}>{p.name} · {money(p.priceCents)}</option>)}</select><span className="mt-1 block text-xs text-[var(--rz-muted)]">Use Ctrl/Cmd to select several.</span></label>
      {limit !== null && <p className={`mt-3 text-xs ${pct > limit ? "text-[var(--rz-danger)]" : "text-[var(--rz-muted)]"}`}>The rules allow at most {limit}% on this selection.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3"><Button disabled={!valid || busy} onClick={() => void create()}>Save for approval</Button>{notice && <p role="status" className="text-xs">{notice}</p>}</div>
    </Card>
    <div className="space-y-3">
      {list.map(p => <Card key={p.id} className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><strong>{p.name}</strong><p className="mt-1 text-xs text-[var(--rz-muted)]">{p.discountPct}% off {p.productIds.map(id => products.find(x => x.id === id)?.name ?? id).join(", ")} · {new Date(p.startsAt).toLocaleDateString()} – {new Date(p.endsAt).toLocaleDateString()}</p></div><Badge>{stateOf(p)}</Badge></div>
        {results.filter(r => r.id === p.id).map(r => <p key={r.id} className="mt-2 text-xs">Results: {r.units} units in {r.orders} orders over {r.days} day(s); {r.unitsBefore} units in {r.ordersBefore} orders in the same time before. A difference is not proof the discount caused it.</p>)}
        {p.status === "pending" && <div className="mt-3 flex gap-2"><Button disabled={busy} onClick={() => void send({ action: "approve", id: p.id }, "Approved.")}>Approve</Button><button type="button" disabled={busy} onClick={() => void send({ action: "reject", id: p.id }, "Rejected.")} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Reject</button></div>}
        {p.status === "approved" && stateOf(p) !== "ended" && <button type="button" disabled={busy} onClick={() => void send({ action: "withdraw", id: p.id }, "Withdrawn.")} className="mt-3 min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Withdraw</button>}
      </Card>)}
      {!list.length && <EmptyState title="No promotions yet" description="Create one above, or approve a slow-stock action on the Overview." />}
    </div>
  </section>
}
