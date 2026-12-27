"use client"

import { useState, type ReactNode } from "react"
import type { MerchantProduct } from "../../types"
import { money } from "../../data/api"
import { checkWatches, remember, type ShopperMemory } from "../../data/memory"
import { productsInSlot, SLOTS } from "../../data/taxonomy"

type Change = (memory: ShopperMemory) => void

/** Everything Rezalee remembers, in one place the shopper can edit or clear. */
const GOES_WITH: Record<string, string[]> = { monitor: ["monitor-arm", "monitor-cable"], laptop: ["laptop-stand", "dock", "laptop-sleeve"], keyboard: ["mouse"], mouse: ["keyboard"], phone: ["charger", "power-bank"], webcam: ["lighting"], microphone: ["headphones"], tablet: ["tablet-keyboard"] }

export function ShopperPanel({ memory, products, onChange, onView, planTotalCents, gear, onForget }: { gear: ReactNode; onForget: () => void; planTotalCents?: number; memory: ShopperMemory; products: MerchantProduct[]; onChange: Change; onView: (id: string) => void }) {
  const [tab, setTab] = useState<"updates" | "gear" | "taste">("updates")
  const alerts = checkWatches(memory, products)
  const ideas = [...new Set(memory.owned.flatMap(id => GOES_WITH[id] ?? []))].filter(id => !memory.owned.includes(id))
    .flatMap(id => productsInSlot(id, products).sort((a, b) => a.priceCents - b.priceCents).slice(0, 1)).slice(0, 4)
  const brands = [...new Set(products.map(p => p.brand))].sort()
  const chips = (values: string[], label: (v: string) => string, remove: (v: string) => void) => <div className="mt-2 flex flex-wrap gap-2">{values.length ? values.map(value => <button key={value} type="button" className="rz-mini" onClick={() => remove(value)} aria-label={`Forget ${label(value)}`}>{label(value)} ×</button>) : <span className="text-xs text-[var(--rz-muted)]">Nothing saved.</span>}</div>
  const picker = (title: string, options: Array<[string, string]>, add: (v: string) => void) => <select aria-label={title} value="" onChange={event => add(event.target.value)} className="rz-add-select mt-2 w-full"><option value="" disabled>{title}</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
  return <div className="space-y-6">
    <div role="tablist" aria-label="For you" className="flex gap-2">{([["updates", `Updates${alerts.length ? ` (${alerts.length})` : ""}`], ["gear", "My gear"], ["taste", "Preferences"]] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="rz-tab">{label}</button>)}</div>
    <div key={tab} role="tabpanel" className="rz-fade space-y-6">
    {tab === "updates" && <>
    {alerts.length > 0 && <section aria-label="Alerts"><h3 className="text-sm font-semibold">New for you</h3>{alerts.map(alert => <div key={alert.productId} className="mt-2 rounded-xl bg-[var(--rz-soft)] p-3 text-sm"><p>{alert.text}</p><div className="mt-2 flex gap-2"><button type="button" className="rz-mini" onClick={() => onView(alert.productId)}>View</button><button type="button" className="rz-mini" onClick={() => onChange(remember(memory, { unwatch: [alert.productId] }))}>Dismiss</button></div></div>)}</section>}
    {!alerts.length && !memory.watches.length && !memory.setup && <p className="rounded-xl border border-dashed border-[var(--rz-border)] p-4 text-sm text-[var(--rz-muted)]">No updates yet. Watch a product to hear about price drops and restocks.</p>}
    {planTotalCents !== undefined && <section><h3 className="text-sm font-semibold">Watch my whole setup</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Tells you when the total of your current plan drops, from any price change or new store offer.</p>
      {memory.setup && planTotalCents < memory.setup.totalCents && <p role="status" className="rz-offer !mx-0">Your setup is now {money(planTotalCents)}, down from {money(memory.setup.totalCents)}.</p>}
      <button type="button" className="rz-mini mt-2" aria-pressed={!!memory.setup} onClick={() => onChange({ ...memory, setup: memory.setup ? undefined : { totalCents: planTotalCents } })}>{memory.setup ? `Watching from ${money(memory.setup.totalCents)} · stop` : `Watch ${money(planTotalCents)}`}</button></section>}
    <section><h3 className="text-sm font-semibold">Product alerts</h3>{memory.watches.length ? <ul className="mt-2 space-y-2">{memory.watches.map(watch => { const product = products.find(p => p.id === watch.productId); return <li key={watch.productId} className="flex items-center justify-between gap-2 text-xs"><span>{product?.name ?? watch.productId}<span className="block text-[var(--rz-muted)]">{watch.kind === "stock" ? "Waiting for stock" : watch.targetCents ? `Alert at ${money(watch.targetCents)} or less` : `Alert below ${money(watch.priceCents)}`}</span></span>{watch.kind === "price" && <input type="number" min={1} aria-label={`Target price for ${product?.name}`} placeholder="Target $" value={watch.targetCents ? watch.targetCents / 100 : ""} onChange={event => { const cents = Math.round(Number(event.target.value) * 100); onChange(remember(memory, { watch: [{ ...watch, targetCents: cents > 0 ? cents : undefined }] })) }} className="rz-add-select !min-h-8 w-24" />}<button type="button" className="rz-mini" onClick={() => onChange(remember(memory, { unwatch: [watch.productId] }))}>Stop</button></li> })}</ul> : <p className="mt-2 text-xs text-[var(--rz-muted)]">Open a product and choose “Alert me on a price drop”.</p>}</section>
    </>}
    {tab === "gear" && <>
    {gear}
    <section><h3 className="text-sm font-semibold">Types you already have (plans skip these)</h3>{chips(memory.owned, id => SLOTS.find(s => s.id === id)?.label ?? id, id => onChange(remember(memory, { disown: [id] })))}{picker("Add something you own", SLOTS.map(s => [s.id, s.label]), id => onChange(remember(memory, { own: [id] })))}</section>
    {ideas.length > 0 && <section><h3 className="text-sm font-semibold">Goes with your gear</h3><ul className="mt-2 space-y-2">{ideas.map(p => <li key={p.id} className="flex items-center justify-between gap-2 text-xs"><span>{p.name} · {money(p.priceCents)}</span><button type="button" className="rz-mini" onClick={() => onView(p.id)}>View</button></li>)}</ul></section>}
    </>}
    {tab === "taste" && <>
    <section><h3 className="text-sm font-semibold">Your usual budget</h3><label className="mt-2 flex items-center gap-2 text-sm">$<input type="number" min={1} aria-label="Usual budget" value={memory.budgetCents === undefined ? "" : memory.budgetCents / 100} onChange={event => { const cents = Math.round(Number(event.target.value) * 100); onChange({ ...memory, budgetCents: cents > 0 ? cents : undefined }) }} className="rz-add-select w-32" /></label></section>
    <section><h3 className="text-sm font-semibold">Brands you prefer</h3>{chips(memory.likes, b => b, b => onChange(remember(memory, { forgetBrands: [b] })))}{picker("Add a preferred brand", brands.map(b => [b, b]), b => onChange(remember(memory, { like: [b] })))}</section>
    <section><h3 className="text-sm font-semibold">Brands you avoid</h3>{chips(memory.avoids, b => b, b => onChange(remember(memory, { forgetBrands: [b] })))}{picker("Add a brand to avoid", brands.map(b => [b, b]), b => onChange(remember(memory, { avoid: [b] })))}</section>
    </>}
    </div>
    <p className="text-xs text-[var(--rz-muted)]">Saved in this browser only.</p>
    <button type="button" className="rz-mini" onClick={() => { onForget(); onChange({ owned: [], likes: [], avoids: [], watches: [] }) }}>Forget everything</button>
  </div>
}
