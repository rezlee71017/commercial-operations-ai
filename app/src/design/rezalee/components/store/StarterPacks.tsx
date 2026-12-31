import { useEffect, useState } from "react"
import type { MerchantProduct, Proposal } from "../../types"
import { Ribbon } from "../shared/Ribbon"
import { money } from "../../data/api"
import type { Offer } from "../../../../core/offers"

type Data = { packs: { ids: string[]; orders: number }[]; orders: number; syntheticOrders: number }

export function StarterPacks({ products, onAddSet, offers = [] }: { offers?: Offer[]; products: MerchantProduct[]; onAddSet: (proposal: Proposal) => unknown }) {
  const [data, setData] = useState<Data | null>(null)
  useEffect(() => { fetch("/api/starter-packs").then(r => r.ok ? r.json() : null).then(setData).catch(() => undefined) }, [])
  const packs = (data?.packs ?? []).map(pack => ({ ...pack, items: pack.ids.map(id => products.find(p => p.id === id)).filter((p): p is MerchantProduct => Boolean(p && p.stock > 0)) })).filter(pack => pack.items.length === pack.ids.length)
  const ready = offers.filter(offer => !offer.repeat).flatMap(offer => {
    const items = offer.items.flatMap(i => { const product = products.find(p => p.id === i.productId); return product && product.stock >= i.qty ? [{ product, qty: i.qty }] : [] })
    if (!items.length || items.length !== offer.items.length) return []
    const full = items.reduce((sum, i) => sum + i.product.priceCents * i.qty, 0)
    return [{ offer, items, full, saved: Math.round(full * offer.discountPct / 100) }]
  })
  const readySection = ready.length > 0 && <section aria-label="Ready packs" className="mt-10">
    <h2 className="font-display text-2xl font-medium tracking-tight">Ready packs</h2>
    <p className="mt-1 text-xs text-[var(--rz-muted)]">Approved by the store. The discount applies in your bag.</p>
    <div className="mt-4 grid gap-4 md:grid-cols-3">{ready.map(({ offer, items, full, saved }) => <article key={offer.id} className="relative flex flex-col overflow-hidden rounded-2xl border border-[var(--rz-border)] p-4 pt-14">
      <Ribbon pct={offer.discountPct} />
      <p className="flex justify-between gap-2 font-semibold"><span>{offer.name}</span></p>
      <ul className="mt-2 flex-1 space-y-1 text-sm">{items.map(i => <li key={i.product.id}>{i.qty} × {i.product.name}</li>)}</ul>
      <p className="mt-3 text-sm"><s className="opacity-60">{money(full)}</s> <strong>{money(full - saved)}</strong> · save {money(saved)}</p>
      <button onClick={() => void onAddSet({ items: offer.items, discountPct: offer.discountPct, explanation: offer.name })} className="mt-3 min-h-10 rounded-lg border border-[var(--rz-border)] text-sm">Add pack to bag</button>
    </article>)}</div>
  </section>
  if (!data || !packs.length) return readySection || null
  return <>{readySection}<section aria-label="Starter packs" className="mt-10">
    <h2 className="font-display text-2xl font-medium tracking-tight">Starter packs</h2>
    <p className="mt-1 text-xs text-[var(--rz-muted)]">{data.packs[0].orders ? `Products that often appear in the same order.${data.syntheticOrders ? ` Includes sample order history (${data.syntheticOrders} of ${data.orders} orders).` : ""}` : "Products that work with each other, from catalog compatibility data."}</p>
    <div className="mt-4 grid gap-4 md:grid-cols-3">{packs.map(pack => <article key={pack.ids.join("-")} className="flex flex-col rounded-2xl border border-[var(--rz-border)] p-4">
      <ul className="flex-1 space-y-2 text-sm">{pack.items.map(item => <li key={item.id} className="flex justify-between gap-3"><span>{item.name}</span><span className="text-[var(--rz-muted)]">{money(item.priceCents)}</span></li>)}</ul>
      <p className="mt-3 text-xs text-[var(--rz-muted)]">{pack.orders > 0 && `Together in ${pack.orders} orders · `}{money(pack.items.reduce((sum, i) => sum + i.priceCents, 0))} before any store discount</p>
      <button onClick={() => void onAddSet({ items: pack.items.map(i => ({ productId: i.id, qty: 1 })), discountPct: 0, explanation: "Starter pack from order history" })} className="mt-3 min-h-10 rounded-lg border border-[var(--rz-border)] text-sm">Add pack to bag</button>
    </article>)}</div>
  </section></>
}
