"use client"

import { useState } from "react"
import type { MerchantProduct } from "../../types"
import { money } from "../../data/api"
import { compatibilityNotes, createMission, missionTitle, planMission, withNeed, withOwned, withPick, withoutNeed, type Mission, type Style, type Taste } from "../../data/mission"
import { applyOffers, type Offer } from "../../../../core/offers"
import { downloadFile, readList, toCsv } from "../../data/files"
import { productFallback } from "../../data/productImages"
import { findSlots, normalize, slotOfKind, SLOTS } from "../../data/taxonomy"
import { parseBudgetCents, understand } from "../../data/understand"
import { Photo } from "../shared/UI"

type Change = (mission: Mission | null) => void
export type AddItems = (items: Array<{ productId: string; qty: number }>) => Promise<boolean> | boolean

const STYLES: Array<[Style, string]> = [["saver", "Lowest price"], ["balanced", "Balanced"], ["premium", "Top tier"]]
const EXAMPLES = ["Desk setup under $1,500, I own a monitor", "Video call setup under $400", "Travel kit under $250", "Creator kit under $600"]

/** Turns a sentence into a plan. Used on the home page and on the bundles page. */
export function MissionStarter({ products, onChange }: { products: MerchantProduct[]; onChange: Change }) {
  const [text, setText] = useState("")
  const [hint, setHint] = useState("")
  const [preview, setPreview] = useState("")
  const start = (value: string) => {
    const intent = understand(value, { products, shownIds: [], cartIds: [] })
    const mission = intent?.type === "mission" ? intent.mission
      : createMission({ goal: value, budgetCents: parseBudgetCents(value), wanted: findSlots(normalize(value)).map(s => ({ slot: s.slot, qty: 1 })) })
    if (!mission) { setHint("Name a goal (desk, video calls, travel, gaming, creator, car, security) or the products you need."); return }
    setHint(""); setText(""); onChange(mission)
  }
  return <section className="rz-starter" aria-labelledby="starter-title">
    <h2 id="starter-title" className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">What are you setting up?</h2>
    <p className="mt-2 text-sm opacity-80">Say the goal, your budget and what you already own. You get a full setup you can change.</p>
    <form className="mt-4 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); if (text.trim()) start(text) }}>
      <input aria-label="Describe your setup" value={text} onChange={event => setText(event.target.value)} placeholder={preview || EXAMPLES[0]} className="rz-starter-input" />
      <button type="submit" className="rz-btn-accent">Plan it</button>
    </form>
    <div className="mt-3 flex flex-wrap gap-2">{EXAMPLES.map(example => <button key={example} type="button" onClick={() => start(example)} onMouseEnter={() => setPreview(example)} onMouseLeave={() => setPreview("")} onFocus={() => setPreview(example)} onBlur={() => setPreview("")} className="rz-starter-chip">{example}</button>)}</div>
    <label title="Upload a shopping list (.txt or .csv, one item per line)" className="mt-3 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-current focus-within:ring-2"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 16V4m0 0-5 5m5-5 5 5M4 20h16"/></svg>
      <input aria-label="Upload a shopping list (.txt or .csv, one item per line)" type="file" accept=".txt,.csv,text/plain,text/csv" className="sr-only" onChange={async event => {
        const file = event.target.files?.[0]; event.target.value = ""
        if (!file) return
        const list = readList((await file.text()).slice(0, 5000), products)
        const mission = list.wanted.length ? createMission({ goal: `My list: ${file.name}`, wanted: list.wanted, onlyWanted: true }) : null
        if (!mission) { setHint("I could not recognise any item in that file."); return }
        setHint(list.unknown.length ? `Not recognised: ${list.unknown.slice(0, 5).join(", ")}` : ""); onChange(mission)
      }} />
    </label>
    {hint && <p role="status" className="mt-3 text-sm">{hint}</p>}
  </section>
}

/** The plan itself: one component for the store, the drawer and the assistant. */
export function MissionBoard({ mission, products, onChange, onAdd, onView, busy, taste, offers = [], onOwn }: { onOwn?: (slot: string) => void; taste?: Taste; offers?: Offer[]; mission: Mission; products: MerchantProduct[]; onChange: Change; onAdd: AddItems; onView?: (id: string) => void; busy?: boolean }) {
  const plan = planMission(mission, products, taste)
  const price = (id: string) => products.find(p => p.id === id)?.priceCents
  const chosen = plan.lines.map(l => ({ productId: l.product.id, qty: l.qty }))
  const savings = applyOffers(chosen, offers, price)
  // Offers that touch this plan but are not fully in it yet.
  const suggested = offers.filter(o => !o.repeat && !savings.applied.some(a => a.id === o.id) && o.items.some(i => { const p = products.find(x => x.id === i.productId); return p && plan.lines.some(l => l.slot === slotOfKind(p.kind)?.id) })).slice(0, 2)
  const fit = compatibilityNotes(plan.lines)
  const [swapping, setSwapping] = useState("")
  const [added, setAdded] = useState<"" | "ok" | "no">("")
  const scale = Math.max(mission.budgetCents ?? plan.totalCents, plan.totalCents, 1)
  const addable = SLOTS.filter(s => !mission.needs.some(n => n.slot === s.id) && products.some(p => s.kinds.includes(p.kind)))
  const change = (next: Mission) => { setAdded(""); onChange(next) }
  return <section className="rz-board" aria-label={missionTitle(mission)}>
    <header className="rz-board-head">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><h3 className="font-display text-2xl font-semibold">{missionTitle(mission)}</h3><p className="mt-1 text-xs opacity-75">“{mission.goal}”</p></div>
        <div className="text-right"><strong className="text-2xl tabular-nums">{money(plan.totalCents)}</strong>{mission.budgetCents !== undefined && <p className="text-xs opacity-75">{plan.overByCents ? `${money(plan.overByCents)} over ${money(mission.budgetCents)}` : `${money(mission.budgetCents - plan.totalCents)} left of ${money(mission.budgetCents)}`}</p>}</div>
      </div>
      <div className="rz-meter" role="img" aria-label="How the budget is spread across items">{plan.lines.map((line, i) => <span key={line.slot} title={`${line.label}: ${money(line.product.priceCents * line.qty)}`} style={{ width: `${(line.product.priceCents * line.qty / scale) * 100}%`, opacity: 1 - (i % 3) * 0.22 }} />)}</div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        {STYLES.map(([style, label]) => <button key={style} type="button" aria-pressed={mission.style === style} onClick={() => change({ ...mission, style, picks: {} })} className="rz-seg">{label}</button>)}
        <label className="ml-auto flex items-center gap-2">Budget $<input type="number" min={1} aria-label="Setup budget" value={mission.budgetCents === undefined ? "" : mission.budgetCents / 100} onChange={event => { const value = Math.round(Number(event.target.value) * 100); change({ ...mission, budgetCents: value > 0 ? value : undefined }) }} className="rz-budget" /></label>
      </div>
      {mission.owned.length > 0 && <p className="mt-3 text-xs opacity-80">Already yours: {mission.owned.map(slot => <button key={slot} type="button" title="Put it back in the plan" onClick={() => change(withNeed(mission, slot))} className="rz-owned">{SLOTS.find(s => s.id === slot)?.label ?? slot} ×</button>)}</p>}
    </header>

    {savings.applied.length > 0 && <p className="rz-offer">Store offer applied at checkout: {savings.applied.map(a => a.name).join(", ")}. You save {money(savings.savedCents)}, so you pay {money(plan.totalCents - savings.savedCents)}.</p>}
    {suggested.map(offer => <div key={offer.id} className="rz-offer flex flex-wrap items-center justify-between gap-2"><span>{offer.discountPct}% off {offer.items.map(i => products.find(p => p.id === i.productId)?.name).join(" + ")}</span><button type="button" className="rz-mini" onClick={() => change(offer.items.reduce((next, item) => withPick(next, item.productId, products), mission))}>Use this offer</button></div>)}
    {plan.lines.length > 1 && <details className="px-4 pt-3 text-xs text-[var(--rz-muted)]">
      <summary className="cursor-pointer font-semibold">{fit.conflicts.length ? `Check before buying: ${fit.conflicts.length} problem${fit.conflicts.length > 1 ? "s" : ""} found` : fit.conditions.length ? `Fits together, with ${fit.conditions.length} thing${fit.conditions.length > 1 ? "s" : ""} to check` : "No compatibility problems found"}</summary>
      <ul className="mt-2 space-y-1">{fit.conflicts.map(t => <li key={t} className="text-[var(--rz-orange)]">{t}</li>)}{fit.works.map(t => <li key={t}>{t}</li>)}{fit.conditions.map(t => <li key={t}>{t}</li>)}<li>Worked out from listed specifications. Items not listed need no connection to each other.</li></ul>
    </details>}
    <ul className="rz-board-grid">
      {plan.lines.map((line, index) => <li key={line.product.id} className="rz-tile" style={{ animationDelay: `${index * 60}ms` }}>
        <button type="button" className="rz-tile-photo" onClick={() => onView?.(line.product.id)} aria-label={`View ${line.product.name}`}><Photo src={line.product.imageUrl} alt={line.product.name} fallbackSrc={productFallback(line.product.category)} className="aspect-square w-full" /></button>
        <div className="flex flex-1 flex-col p-3">
          <p className="text-xs text-[var(--rz-muted)]">{line.label}{line.qty > 1 ? ` × ${line.qty}` : ""}{line.optional ? ", optional" : ""}</p>
          <p className="mt-1 text-sm font-semibold leading-snug">{line.product.name}</p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--rz-orange)]">{money(line.product.priceCents * line.qty)}</p>
          <p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">{line.reason}</p>
          <div className="mt-auto flex flex-wrap gap-1 pt-3">
            <button type="button" className="rz-mini" disabled={!line.alternatives.length} aria-expanded={swapping === line.slot} onClick={() => setSwapping(swapping === line.slot ? "" : line.slot)}>Swap</button>
            <button type="button" className="rz-mini" title="Saves it to your gear, so later plans skip it" onClick={() => { onOwn?.(line.slot); change(withOwned(mission, line.slot)) }}>I have one</button>
            <button type="button" className="rz-mini" onClick={() => change(withoutNeed(mission, line.slot))}>Remove</button>
          </div>
          {swapping === line.slot && <ul className="rz-swap">{line.alternatives.slice(0, 5).map(option => <li key={option.id}><button type="button" onClick={() => { setSwapping(""); change(withPick(mission, option.id, products)) }}><Photo src={option.imageUrl} alt="" fallbackSrc={productFallback(option.category)} className="h-9 w-9 shrink-0 rounded-md" /><span className="min-w-0 flex-1 truncate">{option.name}</span><strong className="tabular-nums">{money(option.priceCents)}</strong></button></li>)}</ul>}
        </div>
      </li>)}
    </ul>
    {plan.missing.length > 0 && <ul className="px-4 text-xs text-[var(--rz-muted)]">{plan.missing.map(item => <li key={item.slot} className="py-0.5">{item.label}: {item.reason}</li>)}</ul>}

    <footer className="flex flex-wrap items-center gap-2 border-t border-[var(--rz-border)] p-4">
      <button type="button" className="rz-btn-accent" disabled={busy || !plan.lines.length} onClick={async () => setAdded(await onAdd(plan.lines.map(l => ({ productId: l.product.id, qty: l.qty }))) ? "ok" : "no")}>Add {plan.lines.length} items to bag</button>
      <select aria-label="Add something to the setup" value="" onChange={event => change(withNeed(mission, event.target.value))} className="rz-add-select"><option value="" disabled>Add an item…</option>{addable.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
      <button type="button" className="rz-mini" onClick={() => downloadFile("rezalee-setup.csv", toCsv([["Item", "Product", "Qty", "Unit price (USD)"], ...plan.lines.map(l => [l.label, l.product.name, l.qty, l.product.priceCents / 100])]))}>Download list</button>
      <button type="button" className="ml-auto text-xs underline" onClick={() => onChange(null)}>Discard plan</button>
      {added && <p role="status" className="w-full text-xs">{added === "ok" ? "Added to your bag at current catalog prices." : "Could not add. Check stock and your bag."}</p>}
    </footer>
  </section>
}

/** A small pill that follows the shopper through the store. */
export function MissionPill({ mission, products, onOpen, taste }: { mission: Mission; products: MerchantProduct[]; onOpen: () => void; taste?: Taste }) {
  const plan = planMission(mission, products, taste)
  return <button type="button" onClick={onOpen} className="rz-pill" aria-label="Open your setup plan">
    <span className="font-semibold">{missionTitle(mission)}</span>
    <span className="tabular-nums">{money(plan.totalCents)}{mission.budgetCents !== undefined ? ` / ${money(mission.budgetCents)}` : ""}</span>
    <span className="rz-pill-count">{plan.lines.length}</span>
  </button>
}
