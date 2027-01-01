"use client"

import { useCallback, useEffect, useState } from "react"
import { segmentCandidates, type CampaignResult } from "../../../../core/campaigns"
import { withOperatorToken } from "@/core/operator-auth-client"
import { money } from "../../data/api"
import type { CustomerRow, Segment } from "../../data/crm"
import type { MerchantProduct, Rules } from "../../types"
import { Badge, Button, Card } from "../shared/UI"

type Campaign = { id: string; name: string; status: string; discountPct: number }

const prefix = (segment: Segment) => `Campaign · ${segment} · `
const windowFrom = (days: number) => { const start = Date.now(); return { startsAt: new Date(start).toISOString(), endsAt: new Date(start + days * 86_400_000).toISOString() } }

/** Segment → opportunity → proposal → margin check → approval → promotion → results. Nothing is sent to anyone. */
export default function CampaignPlanner({ segment, members, products, rules, operatorToken }: { segment: Segment; members: CustomerRow[]; products: MerchantProduct[]; rules: Pick<Rules, "minMarginPct" | "maxDiscountPct">; operatorToken?: string }) {
  const [discount, setDiscount] = useState(10)
  const [days, setDays] = useState(14)
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [results, setResults] = useState<CampaignResult[]>([])
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  const candidates = segmentCandidates(members, products, rules, discount)
  const headers = useCallback(() => withOperatorToken({ "Content-Type": "application/json" }, operatorToken ?? ""), [operatorToken])

  const load = useCallback(async () => {
    const response = await fetch("/api/operator/promotions", { headers: headers(), cache: "no-store" }).catch(() => null)
    const body = await response?.json().catch(() => null)
    if (!response?.ok || !Array.isArray(body?.promotions)) return setNotice(typeof body?.error === "string" ? body.error : "Campaigns could not be loaded.")
    setCampaigns((body.promotions as Campaign[]).filter(p => p.name.startsWith(prefix(segment))))
    setResults(Array.isArray(body.results) ? body.results : [])
  }, [headers, segment])
  useEffect(() => { queueMicrotask(() => void load()) }, [load])

  const send = async (payload: Record<string, unknown>, done: string) => {
    if (busy) return
    setBusy(true)
    const response = await fetch("/api/operator/promotions", { method: "POST", headers: headers(), body: JSON.stringify(payload) }).catch(() => null)
    const body = await response?.json().catch(() => null)
    setNotice(response?.ok ? done : typeof body?.error === "string" ? body.error : "The change was not saved.")
    await load()
    setBusy(false)
  }

  return <Card className="p-5">
    <h3 className="font-semibold">Campaign for {segment}</h3>
    <p className="mt-1 text-xs text-[var(--rz-muted)]">Simulated segment, real store rules. An approved campaign is a promotion every shopper can see; no email or SMS is sent.</p>
    <div className="mt-3 flex flex-wrap gap-4 text-sm">
      <label>Discount {discount}%<input type="range" min="5" max={Math.max(5, rules.maxDiscountPct)} value={discount} onChange={e => setDiscount(Number(e.target.value))} className="ml-2 align-middle" /></label>
      <label>Runs for<select value={days} onChange={e => setDays(Number(e.target.value))} className="ml-2 min-h-9 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2"><option value={7}>7 days</option><option value={14}>14 days</option><option value={30}>30 days</option></select></label>
    </div>
    <ul className="mt-3">{candidates.map(c => {
      const product = products.find(p => p.id === c.productId)!
      return <li key={c.productId} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rz-border)] py-2 text-sm"><span>{product.name}<span className="block text-xs text-[var(--rz-muted)]">{c.reason} · {money(product.priceCents)} → {money(Math.round(product.priceCents * (100 - discount) / 100))}</span></span>
        <button type="button" disabled={busy} onClick={() => void send({ action: "create", name: `${prefix(segment)}${product.name}`.slice(0, 120), productIds: [product.id], discountPct: discount, ...windowFrom(days) }, "Proposal saved. Approve it below.")} className="min-h-9 rounded-lg border border-[var(--rz-orange)] px-3 text-xs">Propose campaign</button></li>
    })}</ul>
    {!candidates.length && <p className="mt-3 text-sm text-[var(--rz-muted)]">No product this segment buys keeps your margin at {discount}%. Try a lower discount.</p>}
    {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
    {campaigns.length > 0 && <div className="mt-4 border-t border-[var(--rz-border)] pt-3"><h4 className="text-sm font-semibold">Proposals and results</h4>{campaigns.map(p => <div key={p.id} className="mt-2 rounded-xl border border-[var(--rz-border)] p-3 text-sm">
      <div className="flex justify-between gap-3"><span>{p.name.slice(prefix(segment).length)} · {p.discountPct}% off</span><Badge>{p.status}</Badge></div>
      {results.filter(r => r.id === p.id).map(r => <p key={r.id} className="mt-1 text-xs text-[var(--rz-muted)]">{r.units} units sold in {r.days} day(s) since it started; {r.unitsBefore} in the same time before. All shoppers count, not only this segment.</p>)}
      {p.status === "pending" && <div className="mt-2 flex gap-2"><Button disabled={busy} onClick={() => void send({ action: "approve", id: p.id }, "Approved. Shoppers see it now.")}>Approve</Button><button type="button" disabled={busy} onClick={() => void send({ action: "reject", id: p.id }, "Rejected.")} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Reject</button></div>}
      {p.status === "approved" && <button type="button" disabled={busy} onClick={() => void send({ action: "withdraw", id: p.id }, "Withdrawn.")} className="mt-2 min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Withdraw</button>}
    </div>)}</div>}
  </Card>
}
