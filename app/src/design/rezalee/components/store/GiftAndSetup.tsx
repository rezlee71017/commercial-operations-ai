import { useMemo, useState } from "react"
import type { MerchantProduct, Proposal, PublicProduct } from "../../types"
import { money } from "../../data/api"
import { GIFT_RECIPIENTS, giftIdeas, mySetupReport } from "../../data/needs"

const field = "min-h-11 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"
const shell = "mx-auto mt-8 max-w-[1344px] px-5 md:px-12"
const panel = "rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 md:p-6"

/** Gift Finder: recipient + budget -> one gift set and up to three single gifts, all from the catalog. */
export function GiftFinder({ products, fallback, onAddProduct, onAddSet }: {
  products: MerchantProduct[]
  fallback: Proposal
  onAddProduct: (id: string) => Promise<boolean> | boolean
  onAddSet: (proposal: Proposal) => Promise<boolean> | boolean
}) {
  const [recipient, setRecipient] = useState("")
  const [budget, setBudget] = useState("")
  const [notice, setNotice] = useState("")
  const budgetCents = budget.trim() && Number(budget) > 0 ? Math.round(Number(budget) * 100) : null
  const ideas = useMemo(() => recipient && budgetCents ? giftIdeas(recipient, budgetCents, products, fallback) : null, [recipient, budgetCents, products, fallback])
  const name = (id: string) => products.find(product => product.id === id)?.name ?? id
  const run = async (action: () => Promise<boolean> | boolean, ok: string) => {
    try { setNotice((await action()) ? ok : "That could not be added. Check the current quote and availability.") } catch { setNotice("That could not be added. Please retry.") }
  }
  return <section className={shell} aria-labelledby="gift-title"><div className={panel}>
    <p className="text-xs font-semibold uppercase tracking-[.18em] text-[var(--rz-orange)]">Gift finder</p>
    <h2 id="gift-title" className="mt-1 font-display text-2xl">Find a gift that fits the person and the budget.</h2>
    <div className="mt-4 grid gap-3 md:grid-cols-[1fr_200px]">
      <label className="text-sm font-semibold">Who is it for?<select value={recipient} onChange={event => { setRecipient(event.target.value); setNotice("") }} className={`${field} mt-2 w-full font-normal`}><option value="">Choose a person…</option>{GIFT_RECIPIENTS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      <label className="text-sm font-semibold">Budget · USD<input type="number" min="1" max="100000" value={budget} onChange={event => { setBudget(event.target.value); setNotice("") }} placeholder="e.g. 150" className={`${field} mt-2 w-full font-normal`} /></label>
    </div>
    {recipient && budgetCents === null && <p className="mt-3 text-xs text-[var(--rz-muted)]">Enter a budget to see ideas.</p>}
    {ideas && !ideas.set && ideas.singles.length === 0 && <p role="status" className="mt-4 text-sm text-[var(--rz-muted)]">Nothing in the catalog fits this budget for {ideas.recipientLabel.toLowerCase()}. Try a higher budget.</p>}
    {ideas && (ideas.set || ideas.singles.length > 0) && <div className="mt-5 grid gap-4 md:grid-cols-2">
      {ideas.set && <article className="rounded-xl border border-[var(--rz-orange)] bg-[var(--rz-orange-soft)] p-4"><h3 className="text-sm font-semibold">Gift set · {money(ideas.setTotalCents ?? 0)}</h3><ul className="mt-2 space-y-1 text-xs text-[var(--rz-muted)]">{ideas.set.items.map(line => <li key={line.productId}>{line.qty} × {name(line.productId)}</li>)}</ul><p className="mt-2 text-[10px] text-[var(--rz-muted)]">Uses as much of your budget as the catalog allows. The price is checked again when added.</p><button type="button" onClick={() => void run(() => onAddSet(ideas.set!), "The gift set was added to your bag.")} className="mt-3 min-h-11 rounded-xl bg-[var(--rz-orange-action)] px-4 text-sm font-semibold text-[var(--rz-bg)]">Add set to bag →</button></article>}
      {ideas.singles.length > 0 && <article className="rounded-xl border border-[var(--rz-border)] p-4"><h3 className="text-sm font-semibold">Single gifts under {money(budgetCents ?? 0)}</h3><ul className="mt-2 space-y-2">{ideas.singles.map(product => <li key={product.id} className="flex flex-wrap items-center justify-between gap-2 text-xs"><span><strong>{product.name}</strong> · {money(product.priceCents)}<span className="block text-[var(--rz-muted)]">{product.kind}</span></span><button type="button" onClick={() => void run(() => onAddProduct(product.id), `${product.name} was added to your bag.`)} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3">Add</button></li>)}</ul></article>}
    </div>}
    {notice && <p role="status" className="mt-3 rounded-lg bg-[var(--rz-green-soft)] p-3 text-xs text-[var(--rz-green)]">{notice}</p>}
  </div></section>
}

/** My Setup: the shopper's own devices (kept on this device), with what is missing around them and what could replace each. */
export function MySetupPanel({ products, ownedIds, onToggleOwned, onOpen }: {
  products: PublicProduct[]
  ownedIds: string[]
  onToggleOwned: (id: string) => void
  onOpen: (product: PublicProduct) => void
}) {
  const [pick, setPick] = useState("")
  const report = useMemo(() => mySetupReport(ownedIds, products), [ownedIds, products])
  const choices = products.filter(product => !ownedIds.includes(product.id)).sort((a, b) => a.name.localeCompare(b.name))
  return <section className={shell} aria-labelledby="setup-title"><div className={panel}>
    <p className="text-xs font-semibold uppercase tracking-[.18em] text-[var(--rz-orange)]">My setup</p>
    <h2 id="setup-title" className="mt-1 font-display text-2xl">What you already own, and what would complete it.</h2>
    <p className="mt-1 text-xs text-[var(--rz-muted)]">Saved on this device only. Suggestions come from catalog relationships, not from your browsing.</p>
    <div className="mt-4 flex flex-wrap gap-2"><select aria-label="Add a product you own" value={pick} onChange={event => setPick(event.target.value)} className={`${field} min-w-0 flex-1`}><option value="">I already own…</option>{choices.map(product => <option key={product.id} value={product.id}>{product.name} · {product.kind}</option>)}</select><button type="button" disabled={!pick} onClick={() => { onToggleOwned(pick); setPick("") }} className="min-h-11 rounded-xl border border-[var(--rz-border)] px-4 text-sm disabled:opacity-40">Add to my setup</button></div>
    {report.owned.length === 0 && <p className="mt-4 rounded-xl border border-dashed border-[var(--rz-border)] p-5 text-center text-sm text-[var(--rz-muted)]">Nothing here yet. Add a product you own, or press “I own this” on any product page.</p>}
    {report.owned.length > 0 && <div className="mt-5 grid gap-4 md:grid-cols-2">
      <article className="rounded-xl border border-[var(--rz-border)] p-4"><h3 className="text-sm font-semibold">You own ({report.owned.length})</h3><ul className="mt-2 space-y-2">{report.owned.map(product => <li key={product.id} className="flex items-center justify-between gap-2 text-xs"><button type="button" onClick={() => onOpen(product)} className="min-w-0 truncate text-left underline">{product.name}</button><button type="button" aria-label={`Remove ${product.name} from my setup`} onClick={() => onToggleOwned(product.id)} className="min-h-9 px-2 text-[var(--rz-danger)]">Remove</button></li>)}</ul></article>
      <article className="rounded-xl border border-[var(--rz-border)] p-4"><h3 className="text-sm font-semibold">Setup check</h3>
        {report.gaps.conflicts.map(({ a, b }) => <p key={`${a.id}-${b.id}`} role="alert" className="mt-2 text-xs text-[var(--rz-danger)]">{a.name} and {b.name} are recorded as not compatible.</p>)}
        {report.gaps.suggestions.length === 0 && report.gaps.conflicts.length === 0 && <p className="mt-2 text-xs text-[var(--rz-muted)]">No recorded gaps for these products.</p>}
        <ul className="mt-2 space-y-2">{report.gaps.suggestions.map(({ product, because }) => <li key={product.id} className="text-xs"><button type="button" onClick={() => onOpen(product)} className="text-left underline">{product.name}</button> · {money(product.priceCents)}<span className="block text-[var(--rz-muted)]">pairs with {because.name}</span></li>)}</ul></article>
      {report.upgrades.length > 0 && <article className="rounded-xl border border-[var(--rz-border)] p-4 md:col-span-2"><h3 className="text-sm font-semibold">Possible upgrades</h3><ul className="mt-2 space-y-2">{report.upgrades.map(entry => <li key={entry.owned.id} className="text-xs"><span className="text-[var(--rz-muted)]">Instead of {entry.owned.name}: </span>{entry.options.map((option, index) => <span key={option.product.id}>{index > 0 && " · "}<button type="button" onClick={() => onOpen(option.product)} className="underline">{option.product.name}</button> (+{money(option.priceDeltaCents)})</span>)}</li>)}</ul><p className="mt-2 text-[10px] text-[var(--rz-muted)]">Differences come from recorded catalog fields only.</p></article>}
    </div>}
  </div></section>
}
