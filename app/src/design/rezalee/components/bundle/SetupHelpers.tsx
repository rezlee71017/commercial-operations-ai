import { useState } from "react"
import type { MerchantProduct, Proposal, PublicProduct } from "../../types"
import { money } from "../../data/api"
import { BAND_LABEL, NEEDS, TIER_LABEL, quizResult, type BudgetBand, type SetupGaps, type Verdict } from "../../data/needs"

const chip = (active: boolean) => `min-h-9 rounded-full border px-3 text-xs ${active ? "border-[var(--rz-green)] bg-[var(--rz-green-soft)] text-[var(--rz-green)]" : "border-[var(--rz-border)] text-[var(--rz-muted)]"}`

export type QuizApply = { goal: string; budgetCents: number; tier: "lowest" | "balanced" | "performance" }

/** Quick Start Quiz: pick a need and a budget feeling; the budget itself comes from real catalog totals. */
export function SetupQuiz({ products, fallback, onApply }: { products: MerchantProduct[]; fallback: Proposal; onApply: (result: QuizApply) => void }) {
  const [needId, setNeedId] = useState("")
  const [band, setBand] = useState<BudgetBand>("standard")
  const [message, setMessage] = useState("")
  const need = NEEDS.find(item => item.id === needId)
  const run = () => {
    const result = quizResult(needId, band, products, fallback)
    if (!result) { setMessage("No setup matches this need in the current catalog. Try another need."); return }
    setMessage("")
    onApply(result)
  }
  return <div className="mb-5 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 md:p-6" aria-labelledby="quiz-title">
    <h3 id="quiz-title" className="font-display text-xl">Not sure where to start?</h3>
    <p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">Pick what you need and how much to spend. We fill in the goal and a budget taken from real catalog prices.</p>
    <fieldset className="mt-4"><legend className="text-sm font-semibold">1. What do you need?</legend>
      <div className="mt-2 flex flex-wrap gap-2">{NEEDS.map(item => <button key={item.id} type="button" aria-pressed={needId === item.id} onClick={() => { setNeedId(item.id); setMessage("") }} className={chip(needId === item.id)}>{item.label}</button>)}</div>
      {need && <p className="mt-2 text-xs text-[var(--rz-muted)]">{need.blurb}</p>}
    </fieldset>
    <fieldset className="mt-4"><legend className="text-sm font-semibold">2. How do you feel about spending?</legend>
      <div className="mt-2 flex flex-wrap gap-2">{(Object.keys(BAND_LABEL) as BudgetBand[]).map(item => <button key={item} type="button" aria-pressed={band === item} onClick={() => setBand(item)} className={chip(band === item)}>{BAND_LABEL[item]}</button>)}</div>
    </fieldset>
    <button type="button" disabled={!needId} onClick={run} className="mt-4 min-h-11 rounded-xl bg-[var(--rz-orange-action)] px-5 text-sm font-semibold text-[var(--rz-bg)] disabled:opacity-40">Show my setups →</button>
    {message && <p role="status" className="mt-3 text-xs text-[var(--rz-danger)]">{message}</p>}
  </div>
}

export function VerdictCard({ verdict }: { verdict: Verdict }) {
  return <section aria-label="Decision verdict" className="mb-5 rounded-2xl border border-[var(--rz-orange)] bg-[var(--rz-orange-soft)] p-4 md:p-5">
    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-orange)]">Rezalee verdict</p>
    <p className="mt-1 text-sm font-semibold">{verdict.headline}</p>
    <ul className="mt-2 space-y-1 text-xs leading-5 text-[var(--rz-muted)]">{verdict.reasons.map(reason => <li key={reason}>• {reason}</li>)}</ul>
    <p className="mt-2 text-[10px] text-[var(--rz-muted)]">Recommended tier: {TIER_LABEL[verdict.recommended]}</p>
  </section>
}

export function GapsCard({ gaps, onAdd }: { gaps: SetupGaps; onAdd: (product: PublicProduct) => void }) {
  if (!gaps.conflicts.length && !gaps.suggestions.length) return null
  return <section aria-label="Setup check" className="mt-4 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-4">
    <h4 className="text-sm font-semibold">Setup check</h4>
    {gaps.conflicts.map(({ a, b }) => <p key={`${a.id}-${b.id}`} role="alert" className="mt-2 text-xs text-[var(--rz-danger)]">{a.name} and {b.name} are recorded as not compatible. Swap one of them.</p>)}
    {gaps.suggestions.length > 0 && <>
      <p className="mt-2 text-xs text-[var(--rz-muted)]">Often added to complete this setup (from catalog relationships):</p>
      <ul className="mt-2 space-y-2">{gaps.suggestions.map(({ product, because }) => <li key={product.id} className="flex flex-wrap items-center justify-between gap-2 text-xs"><span><strong>{product.name}</strong> · {money(product.priceCents)} <span className="text-[var(--rz-muted)]">pairs with {because.name}</span></span><button type="button" onClick={() => onAdd(product)} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3">Add</button></li>)}</ul>
    </>}
  </section>
}

/** Deal-breakers: brands the shopper never wants. They are removed before any setup is built. */
export function DealBreakerBar({ brands, excluded, onToggle }: { brands: string[]; excluded: string[]; onToggle: (brand: string) => void }) {
  if (!brands.length) return null
  return <details className="mt-4 text-xs"><summary className="cursor-pointer font-semibold">Deal-breakers{excluded.length ? ` (${excluded.length} brand${excluded.length > 1 ? "s" : ""} excluded)` : ""}</summary>
    <p className="mt-2 text-[var(--rz-muted)]">Tap a brand to leave it out of every suggested setup.</p>
    <div className="mt-2 flex flex-wrap gap-2">{brands.map(brand => <button key={brand} type="button" aria-pressed={excluded.includes(brand)} onClick={() => onToggle(brand)} className={chip(excluded.includes(brand))}>{excluded.includes(brand) ? "✕ " : ""}{brand}</button>)}</div>
  </details>
}
