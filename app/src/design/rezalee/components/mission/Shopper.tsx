"use client"

import type { MerchantProduct } from "../../types"
import { money } from "../../data/api"
import { checkWatches, remember, type ShopperMemory } from "../../data/memory"
import { SLOTS } from "../../data/taxonomy"

type Change = (memory: ShopperMemory) => void

/** Everything Rezalee remembers, in one place the shopper can edit or clear. */
export function ShopperPanel({ memory, products, onChange, onView }: { memory: ShopperMemory; products: MerchantProduct[]; onChange: Change; onView: (id: string) => void }) {
  const alerts = checkWatches(memory, products)
  const brands = [...new Set(products.map(p => p.brand))].sort()
  const chips = (values: string[], label: (v: string) => string, remove: (v: string) => void) => <div className="mt-2 flex flex-wrap gap-2">{values.length ? values.map(value => <button key={value} type="button" className="rz-mini" onClick={() => remove(value)} aria-label={`Forget ${label(value)}`}>{label(value)} ×</button>) : <span className="text-xs text-[var(--rz-muted)]">Nothing saved.</span>}</div>
  const picker = (title: string, options: Array<[string, string]>, add: (v: string) => void) => <select aria-label={title} value="" onChange={event => add(event.target.value)} className="rz-add-select mt-2 w-full"><option value="" disabled>{title}</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
  return <div className="space-y-6">
    {alerts.length > 0 && <section aria-label="Alerts"><h3 className="text-sm font-semibold">New for you</h3>{alerts.map(alert => <div key={alert.productId} className="mt-2 rounded-xl bg-[var(--rz-soft)] p-3 text-sm"><p>{alert.text}</p><div className="mt-2 flex gap-2"><button type="button" className="rz-mini" onClick={() => onView(alert.productId)}>View</button><button type="button" className="rz-mini" onClick={() => onChange(remember(memory, { unwatch: [alert.productId] }))}>Dismiss</button></div></div>)}</section>}
    <section><h3 className="text-sm font-semibold">Your usual budget</h3><label className="mt-2 flex items-center gap-2 text-sm">$<input type="number" min={1} aria-label="Usual budget" value={memory.budgetCents === undefined ? "" : memory.budgetCents / 100} onChange={event => { const cents = Math.round(Number(event.target.value) * 100); onChange({ ...memory, budgetCents: cents > 0 ? cents : undefined }) }} className="rz-add-select w-32" /></label></section>
    <section><h3 className="text-sm font-semibold">Things you already have</h3>{chips(memory.owned, id => SLOTS.find(s => s.id === id)?.label ?? id, id => onChange(remember(memory, { disown: [id] })))}{picker("Add something you own", SLOTS.map(s => [s.id, s.label]), id => onChange(remember(memory, { own: [id] })))}</section>
    <section><h3 className="text-sm font-semibold">Brands you prefer</h3>{chips(memory.likes, b => b, b => onChange(remember(memory, { forgetBrands: [b] })))}{picker("Add a preferred brand", brands.map(b => [b, b]), b => onChange(remember(memory, { like: [b] })))}</section>
    <section><h3 className="text-sm font-semibold">Brands you avoid</h3>{chips(memory.avoids, b => b, b => onChange(remember(memory, { forgetBrands: [b] })))}{picker("Add a brand to avoid", brands.map(b => [b, b]), b => onChange(remember(memory, { avoid: [b] })))}</section>
    <section><h3 className="text-sm font-semibold">Watch list</h3>{memory.watches.length ? <ul className="mt-2 space-y-2">{memory.watches.map(watch => { const product = products.find(p => p.id === watch.productId); return <li key={watch.productId} className="flex items-center justify-between gap-2 text-xs"><span>{product?.name ?? watch.productId}<span className="block text-[var(--rz-muted)]">{watch.kind === "stock" ? "Waiting for stock" : `Watching for less than ${money(watch.priceCents)}`}</span></span><button type="button" className="rz-mini" onClick={() => onChange(remember(memory, { unwatch: [watch.productId] }))}>Stop</button></li> })}</ul> : <p className="mt-2 text-xs text-[var(--rz-muted)]">Open a product and choose “Watch price”.</p>}</section>
    <p className="text-xs text-[var(--rz-muted)]">Saved in this browser only.</p>
    <button type="button" className="rz-mini" onClick={() => onChange({ owned: [], likes: [], avoids: [], watches: [] })}>Forget everything</button>
  </div>
}
