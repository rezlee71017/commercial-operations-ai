"use client"

import { useCallback, useEffect, useState } from "react"
import { money } from "../../data/api"
import type { MerchantProduct } from "../../types"
import type { Opportunity } from "../../../../core/opportunities"

type StoredOffer = { id: string; name: string; status: string; items: Array<{ productId: string; qty: number }>; discountPct: number; totalCents: number }
type Data = { shoppers: number; sampleShoppers: number; opportunities: Opportunity[]; offers: StoredOffer[] }

/** Unmet demand, turned into offers that a person approves or rejects. */
export default function SellerDemand({ products, operatorToken }: { products: MerchantProduct[]; operatorToken: string }) {
  const [data, setData] = useState<Data | null>(null)
  const [message, setMessage] = useState("")
  const [edits, setEdits] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  const name = (id: string) => products.find(p => p.id === id)?.name ?? id

  const request = useCallback(async (body?: object) => {
    const response = await fetch("/api/operator/offers", {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...(operatorToken ? { Authorization: `Bearer ${operatorToken}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    const json = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(response.status === 401 || response.status === 503 ? "Enter the operator token to manage offers." : json.error ?? "That did not work.")
    return json
  }, [operatorToken])
  const load = useCallback(() => request().then(json => { setData(json); setMessage("") }).catch((error: Error) => setMessage(error.message)), [request])
  useEffect(() => { void load() }, [load])

  const act = async (body: object, done: string) => {
    setBusy(true)
    try { await request(body); await load(); setMessage(done) } catch (error) { setMessage((error as Error).message) } finally { setBusy(false) }
  }
  const decide = (action: "approve" | "reject" | "withdraw", offer: { name: string; items: StoredOffer["items"]; discountPct: number }) =>
    act({ action, name: offer.name, items: offer.items, discountPct: offer.discountPct }, action === "approve" ? "Approved. Shoppers can see this offer now." : action === "reject" ? "Rejected. It will not be proposed again." : "Offer withdrawn.")

  return <section aria-label="Demand and offers" className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 className="text-xl font-semibold">Demand and offers</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">What shoppers planned but could not get, and offers that would close the gap. Nothing goes live without your approval.</p></div>
      <div className="flex gap-2"><button type="button" className="rz-mini" onClick={() => void load()}>Refresh</button><button type="button" className="rz-mini" disabled={busy} onClick={() => act({ action: "sample" }, "Sample shoppers added.")}>Add 10 sample shoppers</button></div>
    </div>
    {message && <p role="status" className="text-sm font-semibold">{message}</p>}
    {data && <p className="text-xs text-[var(--rz-muted)]">{data.shoppers} shopper plans recorded{data.sampleShoppers ? `, ${data.sampleShoppers} of them are samples` : ""}. Proposals come from counting these plans and checking your margin rules, not from a language model.</p>}
    {data && !data.opportunities.length && <p className="rounded-2xl border border-[var(--rz-border)] p-5 text-sm">No proposals yet. Plan a setup as a shopper, or add sample shoppers to see the loop.</p>}
    <div className="grid gap-4 xl:grid-cols-2">{data?.opportunities.map(o => {
      const pct = edits[o.id] ?? o.discountPct
      return <article key={o.id} className="rz-tile p-4">
        <h3 className="font-semibold">{o.title}</h3>
        <p className="mt-1 text-xs text-[var(--rz-muted)]">{o.evidence}</p>
        {o.kind !== "restock" && <>
          <ul className="mt-3 text-sm">{o.items.map(i => <li key={i.productId}>{name(i.productId)}</li>)}</ul>
          <label className="mt-3 block text-xs">Discount {pct}% (your rules allow up to {o.maxDiscountPct}%)<input type="range" min={1} max={o.maxDiscountPct} value={pct} onChange={event => setEdits(all => ({ ...all, [o.id]: Number(event.target.value) }))} className="mt-1 w-full" /></label>
          <p className="text-sm tabular-nums"><s className="text-[var(--rz-muted)]">{money(o.subtotalCents)}</s> <strong>{money(Math.round(o.subtotalCents * (100 - pct) / 100))}</strong></p>
          <div className="mt-3 flex gap-2"><button type="button" className="rz-btn-accent" disabled={busy} onClick={() => decide("approve", { name: o.title, items: o.items, discountPct: pct })}>Approve offer</button><button type="button" className="rz-mini" disabled={busy} onClick={() => decide("reject", { name: o.title, items: o.items, discountPct: pct })}>Reject</button></div>
        </>}
      </article>
    })}</div>
    {data?.offers.some(o => o.status === "approved") && <div><h3 className="text-sm font-semibold">Live offers</h3><ul className="mt-2 space-y-2">{data.offers.filter(o => o.status === "approved").map(o => <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--rz-border)] p-3 text-sm"><span>{o.name}: {o.items.map(i => name(i.productId)).join(" + ")}, {o.discountPct}% off</span><button type="button" className="rz-mini" disabled={busy} onClick={() => decide("withdraw", o)}>Withdraw</button></li>)}</ul></div>}
  </section>
}
