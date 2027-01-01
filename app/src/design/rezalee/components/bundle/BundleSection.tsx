import { ProductRibbon, SalePrice } from "../shared/Ribbon"
import { useMemo, useState } from "react"
import type { MerchantProduct, Proposal, Rules } from "../../types"
import { money } from "../../data/api"
import { usePersistedState } from "../../hooks/usePersistedState"
import { isSavedSetups, type SavedSetup } from "../../data/saved"
import { productFallback } from "../../data/productImages"
import { compatibilityNotes, createMission, planMission, SCENARIOS, withNeed, withoutNeed, withOwned, withPick, type Mission, type Style, type Taste } from "../../data/mission"
import { SLOTS, slotById, productsInSlot } from "../../data/taxonomy"
import { Button, Photo } from "../shared/UI"

export type SharedPlan = { mission: Mission | null; setMission: (next: Mission) => void; taste: Taste; owned: string[]; own: (slot: string) => void }

const STYLES: Array<{ id: Style; label: string }> = [{ id: "saver", label: "Saver" }, { id: "balanced", label: "Balanced" }, { id: "premium", label: "Pro" }]
const card = "rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)]"
const chip = (on: boolean) => `min-h-9 rounded-full border px-3 text-xs ${on ? "border-[var(--rz-green)] bg-[var(--rz-green-soft)] font-semibold text-[var(--rz-green)]" : "border-[var(--rz-border)] text-[var(--rz-muted)]"}`
const start = (scenario: string, budget: number, style: Style, owned: string[] = []) => createMission({ goal: scenario, scenario, budgetCents: budget * 100, style, owned })

export default function BundleSection({ products, proposal, onAddToCart, plan: shared }: {
  plan?: SharedPlan
  products: MerchantProduct[]
  proposal: Proposal
  rules: Rules
  onAddToCart: (proposal: Proposal) => Promise<boolean> | boolean
}) {
  const [local, setLocal] = useState<Mission | null>(() => start("desk", 600, "balanced"))
  const mission = shared?.mission ?? local
  const setMission = shared?.setMission ?? setLocal
  const budget = Math.round((mission?.budgetCents ?? 60000) / 100)
  const [saved, setSaved] = usePersistedState<SavedSetup[]>("savedSetups", [], isSavedSetups)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  const taste = shared?.taste
  const plan = useMemo(() => mission ? planMission(mission, products, taste) : null, [mission, products, taste])
  if (!mission || !plan) return null

  const change = (next: Mission) => { setMission(next); setNotice("") }
  const changeBudget = (value: number) => change({ ...mission, budgetCents: Math.max(1, value) * 100 })
  const save = () => { setSaved(current => [{ id: `setup-${current.length}-${plan.totalCents}`, name: `${title} · ${money(plan.totalCents)}`, items: plan.lines.map(l => ({ productId: l.product.id, qty: l.qty })) }, ...current].slice(0, 12)); setNotice("Saved. Open the heart icon to find it.") }
  const notes = compatibilityNotes(plan.lines)
  const used = budget > 0 ? Math.min(100, Math.round(plan.totalCents / (budget * 100) * 100)) : 100
  const title = SCENARIOS.find(s => s.id === mission.scenario)?.title ?? "Your setup"
  const addable = SLOTS.filter(s => !mission.needs.some(n => n.slot === s.id) && productsInSlot(s.id, products).length > 0)
  const add = async () => {
    setBusy(true); setNotice("")
    try {
      const ok = await onAddToCart({ ...proposal, name: title, explanation: `Built in the bundle builder: ${title}.`, items: plan.lines.map(l => ({ productId: l.product.id, qty: l.qty })), discountPct: 0 })
      setNotice(ok ? "Added to your bag." : "The store check did not pass, so your bag was not changed.")
    } catch { setNotice("Could not add the setup. Please try again.") } finally { setBusy(false) }
  }

  return <section className="border-y border-[var(--rz-border)] bg-[var(--rz-bg)] px-5 py-10 md:px-12">
    <div className="mx-auto max-w-[1344px]">
      <p className="text-xs font-semibold uppercase tracking-[.18em] text-[var(--rz-orange)]">Bundle builder</p>
      <h2 className="mt-2 font-display text-3xl font-medium tracking-tight sm:text-4xl">Pick a goal. Shape the setup.</h2>

      <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-9">{SCENARIOS.map(s => {
        const cover = productsInSlot(s.core[0], products)[0]
        const on = mission.scenario === s.id
        return <button key={s.id} type="button" aria-pressed={on} onClick={() => { const next = start(s.id, budget, mission.style, [...new Set([...mission.owned, ...(shared?.owned ?? [])])]); if (next) change(next) }} className={`${card} overflow-hidden p-2 text-left transition ${on ? "!border-[var(--rz-orange)] ring-1 ring-[var(--rz-orange)]" : ""}`}>{cover && <Photo src={cover.imageUrl} alt="" fallbackSrc={productFallback(cover.category)} className="aspect-[4/3] w-full rounded-lg" />}<span className="mt-2 block text-xs font-semibold">{s.title}</span></button>
      })}</div>

      <div className={`${card} mt-4 flex flex-wrap items-center gap-6 p-4`}>
        <label className="min-w-[220px] flex-1 text-sm font-semibold">Budget · {money(budget * 100)}<input type="range" min={50} max={3000} step={25} value={budget} onChange={e => changeBudget(Number(e.target.value))} className="mt-2 w-full accent-[var(--rz-orange-action)]" /></label>
        <div role="group" aria-label="Price tier" className="flex gap-2">{STYLES.map(s => <button key={s.id} type="button" aria-pressed={mission.style === s.id} onClick={() => change({ ...mission, style: s.id, picks: {} })} className={chip(mission.style === s.id)}>{s.label}</button>)}</div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-3">
          {plan.lines.map(line => <article key={line.slot} className={`${card} p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{line.label}{line.optional && <span className="ml-2 text-xs font-normal text-[var(--rz-muted)]">extra</span>}</p><div className="flex gap-3 text-xs"><button type="button" onClick={() => { shared?.own(line.slot); change(withOwned(mission, line.slot)) }} className="underline">I have one</button><button type="button" onClick={() => change(withoutNeed(mission, line.slot))} className="text-[var(--rz-danger)] underline">Remove</button></div></div>
            <p className="mt-1 text-xs text-[var(--rz-muted)]">{line.reason}</p>
            <div className="rz-scrollbar-hidden mt-3 flex gap-2 overflow-x-auto pb-1">{[line.product, ...line.alternatives].sort((a, b) => a.priceCents - b.priceCents).map(p => <button key={p.id} type="button" aria-pressed={p.id === line.product.id} onClick={() => change(withPick(mission, p.id, products))} className={`relative w-40 shrink-0 overflow-hidden rounded-xl border p-2 text-left ${p.id === line.product.id ? "border-[var(--rz-orange)] bg-[var(--rz-orange-soft)]" : "border-[var(--rz-border)] bg-[var(--rz-bg)]"}`}><ProductRibbon id={p.id} /><Photo src={p.imageUrl} alt="" fallbackSrc={productFallback(p.category)} className="aspect-square w-full rounded-lg" /><span className="mt-2 line-clamp-2 block text-xs">{p.name}</span><strong className="mt-1 block text-sm"><SalePrice id={p.id} priceCents={p.priceCents} format={money} /></strong></button>)}</div>
          </article>)}
          {plan.missing.map(m => <p key={m.slot} className="rounded-xl border border-dashed border-[var(--rz-border)] p-3 text-xs text-[var(--rz-muted)]">{m.label}: {m.reason}</p>)}
          <div className="flex flex-wrap items-center gap-2"><select aria-label="Add another item type" value="" onChange={e => e.target.value && change(withNeed(mission, e.target.value))} className={`${card} min-h-11 px-3 text-sm`}><option value="">＋ Add another item…</option>{addable.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select>{mission.owned.map(id => <button key={id} type="button" onClick={() => change(withNeed(mission, id))} className={chip(true)}>Own: {slotById(id)?.label} ×</button>)}</div>
        </div>

        <aside className={`${card} h-fit p-5 lg:sticky lg:top-4`}>
          <h3 className="font-display text-xl">{title}</h3>
          <ul className="mt-3 space-y-1 text-xs">{plan.lines.map(l => <li key={l.slot} className="flex justify-between gap-2"><span className="min-w-0 truncate">{l.qty > 1 ? `${l.qty} × ` : ""}{l.product.name}</span><strong>{money(l.product.priceCents * l.qty)}</strong></li>)}</ul>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-[var(--rz-soft)]"><div className={`h-full ${plan.overByCents ? "bg-[var(--rz-danger)]" : "bg-[var(--rz-green)]"}`} style={{ width: `${used}%` }} /></div>
          <div className="mt-2 flex items-end justify-between"><span className="text-xs text-[var(--rz-muted)]">{plan.overByCents ? `${money(plan.overByCents)} over budget` : `${money(budget * 100 - plan.totalCents)} left`}</span><strong className="font-display text-2xl">{money(plan.totalCents)}</strong></div>
          {notes.conflicts.map(n => <p key={n} role="alert" className="mt-2 text-xs text-[var(--rz-danger)]">✕ {n}</p>)}
          {notes.conditions.slice(0, 3).map(n => <p key={n} className="mt-2 text-xs text-[var(--rz-muted)]">! {n}</p>)}
          {notes.works.slice(0, 3).map(n => <p key={n} className="mt-2 text-xs text-[var(--rz-green)]">✓ {n}</p>)}
          <Button block className="mt-4" disabled={busy || !plan.lines.length || plan.overByCents > 0 || notes.conflicts.length > 0} onClick={() => void add()}>{busy ? "Adding…" : `Add ${plan.lines.length} items to bag`}</Button>
          <button type="button" disabled={!plan.lines.length || saved.some(x => x.name === `${title} · ${money(plan.totalCents)}`)} onClick={save} className="mt-2 min-h-10 w-full rounded-lg border border-[var(--rz-border)] text-xs disabled:opacity-40">Save setup</button>
          {notice && <p role="status" className="mt-3 text-xs">{notice}</p>}
          <p className="mt-2 text-[10px] text-[var(--rz-muted)]">Listed catalog prices. The store re-checks price and stock when you add.</p>
        </aside>
      </div>
    </div>
  </section>
}
