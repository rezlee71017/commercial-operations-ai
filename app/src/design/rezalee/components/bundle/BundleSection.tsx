import { useEffect, useMemo, useState } from "react"
import type { MerchantProduct, Proposal, Rules } from "../../types"
import { money, getBundleQuote, checkProposal, type BundleQuote } from "../../data/api"
import { buildGoalBundle } from "../../data/bundle-builder"
import { productFallback } from "../../data/productImages"
import { Button, Photo } from "../shared/UI"
import { applyDealBreakers, decisionVerdict, setupGaps } from "../../data/needs"
import { DealBreakerBar, GapsCard, SetupQuiz, VerdictCard, type QuizApply } from "./SetupHelpers"

type Tier = "lowest" | "balanced" | "performance"
type QuoteState = { key: string; status: "success"; value: BundleQuote } | { key: string; status: "error"; message: string }
const TIERS: Array<{ id: Tier; title: string; subtitle: string }> = [
  { id: "lowest", title: "Saver", subtitle: "Keep the total as low as possible" },
  { id: "balanced", title: "Balanced", subtitle: "A practical middle ground" },
  { id: "performance", title: "Pro", subtitle: "More documented specs and higher-tier options" },
]
const GOALS = ["Home office for video calls", "Portable work setup", "Gaming desk", "Travel essentials", "Home security", "Creator kit"]

export default function BundleSection({ products, proposal, rules, onAddToCart }: {
  products: MerchantProduct[]
  proposal: Proposal
  rules: Rules
  onAddToCart: (proposal: Proposal) => Promise<boolean> | boolean
}) {
  const [goal, setGoal] = useState("")
  const [budget, setBudget] = useState("")
  const [tier, setTier] = useState<Tier>("balanced")
  const [edits, setEdits] = useState<Partial<Record<Tier, Proposal>>>({})
  const [addition, setAddition] = useState("")
  const [storedQuote, setQuoteState] = useState<QuoteState | null>(null)
  const [quoteNonce, setQuoteNonce] = useState(0)
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState("")
  const [excludedBrands, setExcludedBrands] = useState<string[]>([])

  const budgetCents = budget.trim() && Number.isFinite(Number(budget)) && Number(budget) > 0 ? Math.round(Number(budget) * 100) : null
  const pool = useMemo(() => applyDealBreakers(products, { excludedBrands, inStockOnly: false }), [products, excludedBrands])
  const brands = useMemo(() => [...new Set(products.map(product => product.brand))].sort(), [products])
  const options = useMemo(() => TIERS.map(item => ({
    ...item,
    proposal: goal.trim().length >= 5 && budgetCents !== null
      ? buildGoalBundle(goal, budgetCents, pool, proposal, item.id)
      : null,
  })), [goal, budgetCents, pool, proposal])
  const selectedBase = options.find(item => item.id === tier)?.proposal ?? null
  const draft = edits[tier] ?? selectedBase
  const draftKey = useMemo(() => draft ? JSON.stringify({ tier, items: draft.items, budgetCents, quoteNonce }) : "empty", [draft, tier, budgetCents, quoteNonce])

  const quoteState = draft && budgetCents !== null ? storedQuote : null

  useEffect(() => {
    if (!draft || budgetCents === null) return
    let active = true
    getBundleQuote(draft, products, budgetCents, "bundle")
      .then(value => { if (active) setQuoteState({ key: draftKey, status: "success", value }) })
      .catch(() => { if (active) setQuoteState({ key: draftKey, status: "error", message: "The current bundle quote could not be refreshed. Retry before adding it." }) })
    return () => { active = false }
  }, [draft, draftKey, products, budgetCents])

  const matchingQuote = quoteState?.key === draftKey ? quoteState : null
  const quote = matchingQuote?.status === "success" ? matchingQuote.value : null
  const quoteLoading = Boolean(draft && !matchingQuote)
  const quoteError = matchingQuote?.status === "error" ? matchingQuote.message : ""
  const checks = useMemo(() => quote?.policy.checks.length ? quote.policy.checks : draft ? checkProposal(draft, rules, products) : [], [quote, draft, rules, products])
  const budgetExceeded = Boolean(quote && budgetCents !== null && quote.totalCents > budgetCents)
  const missing = Boolean(quote?.missingProductIds.length)
  const blocked = quote?.policy.status === "blocked" || quote?.policy.status === "unavailable"
  const canAdd = Boolean(draft && quote && quote.items.length >= 2 && !missing && !blocked && checks.every(check => check.passed) && !budgetExceeded && !quoteError && !quoteLoading)
  const verdict = useMemo(() => decisionVerdict(options.flatMap(option => option.proposal ? [{ tier: option.id, items: option.proposal.items.flatMap(line => products.find(product => product.id === line.productId) ?? []) }] : [])), [options, products])
  const gaps = useMemo(() => draft ? setupGaps(draft.items.map(line => line.productId), products) : { conflicts: [], suggestions: [] }, [draft, products])
  const applyQuiz = (result: QuizApply) => { setGoal(result.goal); setBudget(String(Math.round(result.budgetCents / 100))); setTier(result.tier); setEdits({}); setNotice("") }
  const toggleBrand = (brand: string) => { setExcludedBrands(current => current.includes(brand) ? current.filter(item => item !== brand) : [...current, brand]); setEdits({}); setNotice("") }
  const selectedItems = draft?.items ?? []
  const availableProducts = products.filter(product => (product.isSynthetic || product.stock > 0) && !selectedItems.some(item => item.productId === product.id))
  const updateDraft = (next: (current: Proposal) => Proposal) => {
    if (!draft) return
    setEdits(current => ({ ...current, [tier]: next(draft) }))
    setNotice("")
  }
  const updateQuantity = (productId: string, delta: number) => updateDraft(current => ({ ...current, items: current.items.map(item => item.productId !== productId ? item : { ...item, qty: Math.max(1, Math.min(products.find(p => p.id === productId)?.isSynthetic ? 99 : products.find(p => p.id === productId)?.stock ?? 1, item.qty + delta)) }) }))
  const replaceProduct = (oldId: string, newId: string) => updateDraft(current => ({ ...current, items: current.items.map(item => item.productId === oldId ? { ...item, productId: newId } : item) }))
  const removeProduct = (productId: string) => updateDraft(current => ({ ...current, items: current.items.filter(item => item.productId !== productId) }))
  const addProduct = () => { if (!addition) return; updateDraft(current => ({ ...current, items: [...current.items, { productId: addition, qty: 1 }] })); setAddition("") }
  const retryQuote = () => setQuoteNonce(value => value + 1)
  const addAll = async () => {
    if (!draft || !canAdd || adding) return
    setAdding(true); setNotice("")
    try {
      const added = await onAddToCart(draft)
      setNotice(added ? "Your selected setup was added to the shopping bag." : "The latest cart check did not pass. Your bag was not changed; review the quote and retry.")
    } catch {
      setNotice("The setup could not be added. Your bag was not confirmed; please retry.")
    } finally { setAdding(false) }
  }

  return <section className="border-y border-[var(--rz-border)] bg-[var(--rz-bg)] px-5 py-10 md:px-12">
    <div className="mx-auto max-w-[1344px]">
      <div className="mb-7 max-w-3xl"><p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-[var(--rz-orange)]">Build around the outcome</p><h2 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">A setup that works together.</h2><p className="mt-3 text-sm leading-6 text-[var(--rz-muted)]">Describe the job, set a budget and compare three catalog-based approaches. Edit any item; the quote refreshes before the whole setup is added to your bag.</p></div>
      <SetupQuiz products={products} fallback={proposal} onApply={applyQuiz} />
      <div className="grid gap-4 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 md:grid-cols-[1fr_220px] md:p-6">
        <div><label htmlFor="bundle-goal" className="block text-sm font-semibold">What are you trying to accomplish?</label><textarea id="bundle-goal" value={goal} onChange={event => { setGoal(event.target.value); setEdits({}); setNotice("") }} placeholder="Example: home office for video calls and focused work…" className="mt-2 min-h-24 w-full resize-y rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3 text-sm"/><div className="mt-3 flex flex-wrap gap-2">{GOALS.map(item => <button key={item} type="button" onClick={() => { setGoal(item); setEdits({}); setNotice("") }} className={`min-h-9 rounded-full border px-3 text-xs ${goal === item ? "border-[var(--rz-green)] bg-[var(--rz-green-soft)] text-[var(--rz-green)]" : "border-[var(--rz-border)] text-[var(--rz-muted)]"}`}>{item}</button>)}</div></div>
        <div><label htmlFor="bundle-budget" className="block text-sm font-semibold">Total budget · USD</label><input id="bundle-budget" type="number" min="1" max="100000" step="1" value={budget} onChange={event => { setBudget(event.target.value); setEdits({}); setNotice("") }} placeholder="e.g. 300" className="mt-2 min-h-11 w-full rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"/><p className="mt-2 text-xs leading-5 text-[var(--rz-muted)]">Budget is a hard ceiling for suggestions and quote review.</p></div>
      </div>
      <DealBreakerBar brands={brands} excluded={excludedBrands} onToggle={toggleBrand} />

      {goal.trim().length >= 5 && budgetCents !== null && <>
        <div className="my-6 grid gap-3 md:grid-cols-3">{options.map(item => {
          const estimate = item.proposal?.items.reduce((sum, line) => sum + (products.find(product => product.id === line.productId)?.priceCents ?? 0) * line.qty, 0) ?? null
          return <button key={item.id} type="button" disabled={!item.proposal} onClick={() => { setTier(item.id); setNotice("") }} aria-pressed={tier === item.id} className={`rounded-2xl border p-4 text-left transition ${tier === item.id ? "border-[var(--rz-orange)] bg-[var(--rz-orange-soft)] ring-1 ring-[var(--rz-orange)]" : "border-[var(--rz-border)] bg-[var(--rz-surface)]"} disabled:opacity-40`}><span className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-orange)]">{item.title}</span><span className="mt-2 block text-sm font-semibold">{item.subtitle}</span><span className="mt-3 block text-xl font-display">{estimate === null ? "No match" : money(estimate)}</span><span className="mt-1 block text-[10px] text-[var(--rz-muted)]">{estimate === null ? "Try a different budget or goal" : `${item.proposal?.items.length ?? 0} items · catalog estimate, not final price`}</span></button>
        })}</div>
        {verdict && <VerdictCard verdict={verdict} />}

        {draft && <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <section className="rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 md:p-6"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-display text-xl">{draft.name}</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">{draft.explanation}</p></div><span className="rounded-full bg-[var(--rz-soft)] px-3 py-1.5 text-xs">{draft.items.length} products</span></div>
            <div className="space-y-3">{draft.items.map(line => {
              const product = products.find(item => item.id === line.productId)
              if (!product) return <p key={line.productId} role="alert" className="text-sm text-[var(--rz-danger)]">Product unavailable: {line.productId}</p>
              const related = product.compatibleWith.filter(id => draft.items.some(other => other.productId === id))
              return <article key={line.productId} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"><Photo src={product.imageUrl} alt={product.name} fallbackSrc={productFallback(product.category)} className="h-16 w-16 rounded-lg"/><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{product.name}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.kind} · {product.isSynthetic ? "Availability not verified" : product.stock > 0 ? "Available in catalog" : "Unavailable"}</p><p className="mt-1 text-[10px] text-[var(--rz-muted)]">{related.length ? "Recorded compatibility relationship present" : "Compatibility with the other selected items is not confirmed"}</p><select aria-label={`Swap ${product.name}`} value={product.id} onChange={event => replaceProduct(product.id, event.target.value)} className="mt-2 min-h-9 max-w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-2 text-xs"><option value={product.id}>Keep this product</option>{products.filter(candidate => candidate.id !== product.id && (candidate.isSynthetic || candidate.stock > 0) && !draft.items.some(other => other.productId === candidate.id)).map(candidate => <option key={candidate.id} value={candidate.id}>Swap for {candidate.name}</option>)}</select></div><div className="flex items-center gap-2"><button aria-label={`Decrease ${product.name} quantity`} disabled={line.qty <= 1} onClick={() => updateQuantity(product.id, -1)} className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--rz-border)] disabled:opacity-40">−</button><span className="min-w-5 text-center text-sm">{line.qty}</span><button aria-label={`Increase ${product.name} quantity`} disabled={!product.isSynthetic && line.qty >= product.stock} onClick={() => updateQuantity(product.id, 1)} className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--rz-border)] disabled:opacity-40">＋</button><button onClick={() => removeProduct(product.id)} className="min-h-9 px-2 text-xs text-[var(--rz-danger)] underline">Remove</button></div></article>
            })}</div>
            <div className="mt-4 flex flex-wrap gap-2"><select aria-label="Add a product to the bundle" value={addition} onChange={event => setAddition(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"><option value="">Add another product…</option>{availableProducts.map(product => <option key={product.id} value={product.id}>{product.name} · {product.kind}</option>)}</select><button disabled={!addition} onClick={addProduct} className="min-h-11 rounded-xl border border-[var(--rz-border)] px-4 text-sm disabled:opacity-40">Add item</button></div>
            <GapsCard gaps={gaps} onAdd={product => updateDraft(current => ({ ...current, items: [...current.items, { productId: product.id, qty: 1 }] }))} />
          </section>
          <aside className="h-fit rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5"><h3 className="text-sm font-semibold">Live quote</h3>{quoteLoading && <p role="status" className="mt-3 text-xs text-[var(--rz-muted)]">Refreshing the current quote…</p>}{quoteError && <div role="alert" className="mt-3 text-sm text-[var(--rz-danger)]">{quoteError}<button onClick={retryQuote} className="ml-2 underline">Retry</button></div>}{quote && <><div className="mt-4 space-y-2">{quote.items.map(line => <div key={line.product.id} className="flex justify-between gap-2 text-xs"><span>{line.product.name} × {line.qty}</span><strong>{money(line.lineTotalCents)}</strong></div>)}</div><div className="my-4 border-t border-[var(--rz-border)] pt-4"><div className="flex items-center justify-between gap-2"><span className="text-sm text-[var(--rz-muted)]">Current total</span><strong className="font-display text-2xl">{money(quote.totalCents)}</strong></div><p className="mt-2 text-xs text-[var(--rz-muted)]">Budget: {money(budgetCents)}</p><p className="mt-2 text-xs text-[var(--rz-muted)]">{quote.policy.status === "validated" ? "Seller policy quote validated." : quote.policy.status === "demo" ? "Local catalog estimate only; seller policy is not connected." : "Seller policy quote unavailable."}</p>{budgetExceeded && <p role="alert" className="mt-2 text-xs text-[var(--rz-danger)]">This setup is over budget.</p>}{blocked && <p role="alert" className="mt-2 text-xs text-[var(--rz-danger)]">This quote cannot be added until the server can validate it.</p>}{missing && <p role="alert" className="mt-2 text-xs text-[var(--rz-danger)]">One or more products are missing from the current quote.</p>}</div></>}{quote?.items.length === 0 && <p className="text-xs text-[var(--rz-muted)]">No available products in this setup.</p>}<Button block disabled={!canAdd || adding} onClick={() => void addAll()}>{adding ? "Adding setup…" : "Add all to bag →"}</Button>{notice && <p role="status" className="mt-3 rounded-lg bg-[var(--rz-green-soft)] p-3 text-xs text-[var(--rz-green)]">{notice}</p>}</aside>
        </div>}
      </>}
      {goal.trim().length >= 5 && budgetCents === null && <p role="alert" className="mt-4 text-sm text-[var(--rz-danger)]">Enter a valid budget greater than zero to see the three setups.</p>}
      {!goal.trim() && <div className="mt-6 rounded-2xl border border-dashed border-[var(--rz-border)] p-8 text-center"><p className="text-sm font-medium">Start with a goal.</p><p className="mt-1 text-xs text-[var(--rz-muted)]">Choose a prompt above or describe the setup you need.</p></div>}
    </div>
  </section>
}
