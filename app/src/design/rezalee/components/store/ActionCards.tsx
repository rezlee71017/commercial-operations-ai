"use client"

import type { MerchantProduct } from "../../types"
import { compareRows, reviewCart } from "../../data/chat-actions"
import { productFallback } from "../../data/productImages"
import { money } from "../../data/api"
import { Photo } from "../shared/UI"
import { AddToCart } from "../shared/AddToCart"

type Add = (id: string) => void

export function CompareCard({ items, cartLines, pendingIds, onAdd }: { items: MerchantProduct[]; cartLines: Array<{ productId: string; qty: number }>; pendingIds: string[]; onAdd: (id: string, qty: number) => void }) {
  const lowest = Math.min(...items.map(p => p.priceCents))
  const rows = compareRows(items)
  return <section className="rz-rise mt-3 overflow-x-auto rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3">
    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-orange)]">Side by side</p>
    <table className="mt-2 w-full table-fixed text-left text-xs" style={{ minWidth: `${8 + items.length * 11}rem` }}>
      <thead><tr className="align-top"><th className="w-28" />{items.map(p => <th key={p.id} className="p-2 font-normal">
        <Photo src={p.imageUrl} alt={p.name} fallbackSrc={productFallback(p.category)} className="aspect-[4/3] w-full rounded-xl" />
        <p className="mt-2 text-sm font-semibold leading-snug">{p.name}</p>
        <p className={`mt-1 inline-block rounded-md px-1.5 text-sm font-semibold ${p.priceCents === lowest ? "bg-[var(--rz-green-soft)] text-[var(--rz-green)]" : ""}`}>{money(p.priceCents)}</p>
      </th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.label} className={`border-t border-[var(--rz-border)] ${row.differs ? "" : "text-[var(--rz-muted)]"}`}>
        <th scope="row" className="py-2 pr-2 font-medium capitalize text-[var(--rz-muted)]">{row.label}</th>
        {row.values.map((value, index) => <td key={items[index].id} className={`p-2 ${row.differs ? "font-medium" : ""}`}>{value}</td>)}
      </tr>)}
      <tr className="border-t border-[var(--rz-border)]"><td />{items.map(p => <td key={p.id} className="p-2"><AddToCart name={p.name} stock={p.stock} inCart={cartLines.find(line => line.productId === p.id)?.qty ?? 0} pending={pendingIds.includes(p.id)} onAdd={qty => onAdd(p.id, qty)} /></td>)}</tr></tbody>
    </table>
  </section>
}

export function CartReviewCard({ lines, products, onAdd, pendingIds }: { lines: Array<{ productId: string; qty: number; unitPriceCents: number }>; products: MerchantProduct[]; onAdd: Add; pendingIds: string[] }) {
  const { items, extras, totalCents } = reviewCart(lines, products)
  if (!items.length) return <p className="mt-3 text-sm text-[var(--rz-muted)]">Your cart is empty now.</p>
  const row = (p: MerchantProduct, note: string) => <div key={p.id} className="flex items-center gap-3 rounded-xl border border-[var(--rz-border)] p-2">
    <Photo src={p.imageUrl} alt={p.name} fallbackSrc={productFallback(p.category)} className="h-14 w-14 shrink-0 rounded-lg" />
    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{p.name}</p><p className="text-xs text-[var(--rz-muted)]">{note} · {money(p.priceCents)}</p></div>
    <button onClick={() => onAdd(p.id)} disabled={pendingIds.includes(p.id)} aria-label={`Add ${p.name} to cart`} className="min-h-10 min-w-10 rounded-full bg-[var(--rz-green)] text-lg text-[var(--rz-bg)] transition-transform hover:scale-110 disabled:opacity-40">+</button>
  </div>
  return <section className="rz-rise mt-3 space-y-3 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3">
    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-orange)]">Your cart, reviewed</p>
    {items.map(item => <div key={item.product.id} className="space-y-2">
      <p className="flex justify-between gap-3 text-sm"><span>{item.product.name} × {item.qty}</span><strong>{money(item.unitPriceCents * item.qty)}</strong></p>
      {item.cheaper ? row(item.cheaper, "Cheaper, same type (specs may differ)") : <p className="text-xs text-[var(--rz-green)]">✓ No cheaper option of this type in the catalog</p>}
    </div>)}
    {extras.length > 0 && <div className="space-y-2"><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-muted)]">Goes with it</p>{extras.map(p => row(p, "Recorded as compatible"))}</div>}
    <p className="border-t border-[var(--rz-border)] pt-2 text-right text-sm">Cart total <strong>{money(totalCents)}</strong></p>
  </section>
}
