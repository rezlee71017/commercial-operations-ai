import { useEffect, useMemo, useState } from "react"
import type { MerchantProduct, Proposal, Rules } from "../../types"
import { money, getBundleQuote, checkProposal, type BundleQuote } from "../../data/api"
import { buildGoalBundle } from "../../data/bundle-builder"
import { customerRuleLabel } from "../../data/quote-labels"
import { Button, Photo } from "../shared/UI"

type Step = 1 | 2 | 3 | 4

type QuoteState = { key: string; status: "success"; value: BundleQuote } | { key: string; status: "error"; message: string }

export default function BundleSection({ products, proposal, rules, onAddToCart }: {
  products: MerchantProduct[]
  proposal: Proposal
  rules: Rules
  onAddToCart: (proposal: Proposal) => Promise<boolean> | boolean
}) {
  const [step, setStep] = useState<Step>(1)
  const [goal, setGoal] = useState("")
  const [budget, setBudget] = useState("")
  const [draft, setDraft] = useState<Proposal>({ ...proposal, discountPct: 0 })
  const [addition, setAddition] = useState("")
  const [quoteState, setQuoteState] = useState<QuoteState | null>(null)
  const [inputError, setInputError] = useState("")
  const [approving, setApproving] = useState(false)
  const [approved, setApproved] = useState(false)
  const [approvalError, setApprovalError] = useState("")

  const budgetCents = budget.trim() && Number.isFinite(Number(budget)) && Number(budget) > 0 ? Math.round(Number(budget) * 100) : null
  const draftKey = useMemo(() => JSON.stringify({ items: draft.items, budgetCents }), [draft.items, budgetCents])
  useEffect(() => {
    let active = true
    getBundleQuote(draft, products, budgetCents ?? undefined, "bundle")
      .then(value => { if (active) setQuoteState({ key: draftKey, status: "success", value }) })
      .catch(() => { if (active) setQuoteState({ key: draftKey, status: "error", message: "The bundle quote could not be refreshed. Retry before approving." }) })
    return () => { active = false }
  }, [draft, draftKey, products, budgetCents])

  const matchingQuoteState = quoteState?.key === draftKey ? quoteState : null
  const currentQuote = matchingQuoteState?.status === "success" ? matchingQuoteState.value : null
  const quoteLoading = matchingQuoteState === null
  const quoteError = matchingQuoteState?.status === "error" ? matchingQuoteState.message : ""
  const checks = useMemo(() => currentQuote?.policy.checks.length ? currentQuote.policy.checks : checkProposal(draft, rules, products), [currentQuote, draft, rules, products])
  const budgetExceeded = Boolean(currentQuote && budgetCents !== null && currentQuote.totalCents > budgetCents)
  const allChecksPass = checks.every(check => check.passed)
  const canApprove = Boolean(currentQuote && (currentQuote.policy.status === "validated" || currentQuote.policy.status === "demo") && budgetCents !== null && currentQuote.items.length >= 2 && currentQuote.missingProductIds.length === 0 && allChecksPass && !budgetExceeded && !quoteError)
  const availableProducts = products.filter(product => product.stock > 0 && !draft.items.some(item => item.productId === product.id))

  const generateProposal = () => {
    if (goal.trim().length < 8) { setInputError("Tell us a little more about the outcome you want."); return }
    if (!budgetCents) { setInputError("Enter a valid budget greater than zero."); return }
    const generated = buildGoalBundle(goal, budgetCents, products, proposal)
    if (!generated) {
      setInputError("We couldn't find at least two in-stock, goal-relevant catalog products within this budget. Try a different goal or budget.")
      return
    }
    setDraft({ ...generated, items: generated.items.map(item => ({ ...item })), discountPct: 0 })
    setInputError("")
    setApprovalError("")
    setApproved(false)
    setStep(2)
  }

  const updateQuantity = (productId: string, delta: number) => {
    setDraft(current => ({
      ...current,
      items: current.items.map(item => item.productId !== productId ? item : { ...item, qty: Math.max(1, item.qty + delta) }),
    }))
    setApproved(false)
  }

  const replaceProduct = (oldId: string, newId: string) => {
    if (!newId) return
    setDraft(current => ({
      ...current,
      items: current.items.map(item => item.productId === oldId ? { ...item, productId: newId } : item),
    }))
    setApproved(false)
  }

  const removeProduct = (productId: string) => {
    setDraft(current => ({ ...current, items: current.items.filter(item => item.productId !== productId) }))
    setApproved(false)
  }

  const addProduct = () => {
    if (!addition) return
    setDraft(current => ({ ...current, items: [...current.items, { productId: addition, qty: 1 }] }))
    setAddition("")
    setApproved(false)
  }

  const approveBundle = async () => {
    if (!canApprove) return
    setApproving(true)
    setApprovalError("")
    try {
      const added = await onAddToCart(draft)
      if (added === false) throw new Error("Cart stock validation failed")
      setApproved(true)
    } catch {
      setApprovalError("The bundle could not be added. Your bag was not confirmed; retry when ready.")
    } finally {
      setApproving(false)
    }
  }

  const steps = ["Goal & budget", "Edit proposal", "Live validation", "Approval"] as const
  return <section className="border-y border-[var(--rz-border)] bg-[var(--rz-bg)] px-5 py-12 md:px-12">
    <div className="mx-auto max-w-[1344px]">
      <div className="mb-8 max-w-3xl">
        <p className="mb-3 text-xs font-semibold uppercase tracking-[.18em] text-[var(--rz-muted)]">Connected by design · Bundle studio</p>
        <h2 className="font-display text-4xl font-medium leading-tight tracking-tight">Build a setup around your goal.</h2>
        <p className="mt-3 text-sm leading-6 text-[var(--rz-muted)]">A catalog-matched proposal is checked against recorded compatibility, current stock, and seller rules. Synthetic demo data is labeled where applicable.</p>
      </div>

      <ol aria-label="Bundle builder steps" className="mb-8 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((label, index) => {
          const number = (index + 1) as Step
          return <li key={label}><button type="button" onClick={() => number <= step && setStep(number)} aria-current={step === number ? "step" : undefined} disabled={number > step} className={`flex min-h-12 w-full items-center gap-2 rounded-xl border px-3 text-left text-xs ${step === number ? "border-[var(--rz-green)] bg-[var(--rz-green)] font-semibold text-[var(--rz-bg)]" : number < step ? "border-[var(--rz-border)] bg-[var(--rz-surface)] text-[var(--rz-green)]" : "border-[var(--rz-border)] bg-transparent text-[var(--rz-muted)]"}`}><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-current">{number}</span>{label}</button></li>
        })}
      </ol>

      {step === 1 && <div className="grid gap-6 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 md:grid-cols-[1.2fr_.8fr] md:p-8">
        <div><label htmlFor="bundle-goal" className="block text-sm font-semibold">What are you trying to build?</label><textarea id="bundle-goal" value={goal} onChange={event => { setGoal(event.target.value); setInputError("") }} placeholder="Example: a compact home-office setup for video calls and focused work…" className="mt-3 min-h-32 w-full resize-y rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 text-sm" /><p className="mt-2 text-xs text-[var(--rz-muted)]">Be specific about the use case. Products are selected from the current catalog using your goal, budget, stock, and recorded compatibility.</p></div>
        <div className="flex flex-col justify-between gap-5"><div><label htmlFor="bundle-budget" className="block text-sm font-semibold">Your total budget · USD</label><input id="bundle-budget" type="number" min="1" max="100000" step="1" value={budget} onChange={event => { setBudget(event.target.value); setInputError("") }} placeholder="e.g. 300" className="mt-3 min-h-12 w-full rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] px-4 text-sm" /><p className="mt-2 text-xs text-[var(--rz-muted)]">The quote is checked against this budget before approval.</p></div><div><Button block disabled={!goal.trim() || !budget.trim()} onClick={generateProposal}>Generate proposal <span aria-hidden="true">→</span></Button>{inputError && <p role="alert" className="mt-3 text-sm text-[var(--rz-danger)]">{inputError}</p>}</div></div>
      </div>}

      {step === 2 && <div className="grid gap-6 lg:grid-cols-[.8fr_1.2fr]">
        <section className="rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 md:p-7"><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-orange)]">Catalog-matched proposal</p><h3 className="mt-3 font-display text-2xl font-semibold">{draft.name || "Your connected setup"}</h3><p className="mt-3 text-sm leading-6 text-[var(--rz-muted)]">{draft.explanation}</p><div className="mt-6 rounded-xl bg-[var(--rz-bg)] p-4"><p className="text-sm font-semibold">Seller-controlled pricing</p><p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">Only the seller-configured discount outcome is applied; customers cannot set a discount. Any eligible bundle discount must come from seller rules and be confirmed by the server.</p></div><div className="mt-7 flex flex-wrap gap-2"><button onClick={() => setStep(1)} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Change goal</button><Button onClick={() => setStep(3)}>Review live quote →</Button></div></section>
        <section className="space-y-3 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 md:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-semibold">Edit your proposed items</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Swap, remove, add, or change quantities before validation.</p></div><span className="rounded-full bg-[var(--rz-bg)] px-3 py-2 text-xs text-[var(--rz-muted)]">{draft.items.length} lines</span></div>
          {draft.items.length === 0 && <div className="rounded-xl border border-dashed border-[var(--rz-border)] p-7 text-center"><p className="text-sm font-medium">Your proposal is empty.</p><p className="mt-1 text-xs text-[var(--rz-muted)]">Add at least two compatible products to continue.</p></div>}
          {draft.items.map(item => {
            const product = products.find(candidate => candidate.id === item.productId)
            if (!product) return <div key={item.productId} role="alert" className="rounded-xl border border-[var(--rz-danger)] p-3 text-sm text-[var(--rz-danger)]">Missing catalog product: {item.productId} <button onClick={() => removeProduct(item.productId)} className="ml-2 underline">Remove</button></div>
            return <article key={item.productId} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"><Photo src={product.imageUrl} alt={product.name} className="h-16 w-16 shrink-0 rounded-lg" illustrative={false}/><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{product.name}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.category} · {product.kind} · {product.stock} in stock ({product.isSynthetic ? "synthetic demo" : "catalog"})</p><select aria-label={`Swap ${product.name}`} value={product.id} onChange={event => replaceProduct(product.id, event.target.value)} className="mt-2 min-h-9 max-w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-2 text-xs"><option value={product.id}>Keep this product</option>{products.filter(candidate => candidate.id !== product.id && candidate.stock > 0 && !draft.items.some(other => other.productId === candidate.id)).map(candidate => <option key={candidate.id} value={candidate.id}>Swap for {candidate.name}</option>)}</select></div><div className="flex items-center gap-2"><button aria-label={`Decrease ${product.name} quantity`} disabled={item.qty <= 1} onClick={() => updateQuantity(product.id, -1)} className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--rz-border)] disabled:opacity-40">−</button><span className="min-w-6 text-center text-sm font-semibold">{item.qty}</span><button aria-label={`Increase ${product.name} quantity`} disabled={item.qty >= product.stock} onClick={() => updateQuantity(product.id, 1)} className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--rz-border)] disabled:opacity-40">＋</button><button onClick={() => removeProduct(product.id)} className="min-h-9 px-2 text-xs text-[var(--rz-danger)] underline">Remove</button></div></article>
          })}
          <div className="flex flex-wrap gap-2"><select aria-label="Add a product to the bundle" value={addition} onChange={event => setAddition(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"><option value="">Add another product…</option>{availableProducts.map(product => <option key={product.id} value={product.id}>{product.name} · {product.kind}</option>)}</select><Button disabled={!addition} onClick={addProduct}>Add item</Button></div>
        </section>
      </div>}

      {step === 3 && <div className="grid gap-6 lg:grid-cols-[.8fr_1.2fr]">
        <section className="rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 md:p-7"><h3 className="text-lg font-semibold">Seller-rule catalog quote</h3>{quoteLoading && <p role="status" className="mt-4 text-sm text-[var(--rz-muted)]">Refreshing quote from the catalog data layer…</p>}{quoteError && <div role="alert" className="mt-4 rounded-xl bg-[var(--rz-danger-soft)] p-4 text-sm text-[var(--rz-danger)]"><p>{quoteError}</p><button onClick={() => setDraft(current => ({ ...current }))} className="mt-2 min-h-9 underline">Retry quote</button></div>}{currentQuote && <><div className="mt-5 space-y-3">{currentQuote.items.map(line => <div key={line.product.id} className="flex items-center justify-between gap-3 border-b border-[var(--rz-border)] pb-3 text-sm"><span>{line.product.name} × {line.qty}</span><strong>{money(line.lineTotalCents)}</strong></div>)}</div><div className="mt-5 flex items-center justify-between gap-3"><span className="text-sm text-[var(--rz-muted)]">Quoted total</span><strong className="font-display text-3xl">{money(currentQuote.totalCents)}</strong></div><p className="mt-2 text-xs text-[var(--rz-muted)]">Budget: {budgetCents !== null ? money(budgetCents) : "Not set"}</p><p className="mt-2 text-xs text-[var(--rz-muted)]">Seller rule outcome: {currentQuote.policy.outcome} {currentQuote.policy.maxAllowedDiscountPct !== null ? `(seller maximum: ${currentQuote.policy.maxAllowedDiscountPct}%; applied: ${currentQuote.policy.appliedDiscountPct}%)` : ""}</p>{currentQuote.policy.status === "unavailable" && <p role="alert" className="mt-3 text-sm text-[var(--rz-danger)]">Seller rules could not be validated. Approval is disabled.</p>}{budgetExceeded && <p role="alert" className="mt-3 text-sm text-[var(--rz-danger)]">This proposal exceeds your budget. Return to editing or change your budget.</p>}</>}{currentQuote?.items.length === 0 && <p className="mt-4 text-sm text-[var(--rz-muted)]">No available products in this proposal. Return to editing.</p>}</section>
        <section className="rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 md:p-7"><h3 className="text-lg font-semibold">Validation before approval</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">{currentQuote?.policy.status === "validated" ? "Server-side seller policy has validated this quote. Only the seller-configured discount outcome is applied; customers cannot set a discount." : "Synthetic demo checks are indicative only. Seller-side policy must confirm any commercial outcome; no customer-entered discount is applied."}</p><div className="mt-5 space-y-3">{checks.map(check => <div key={check.rule} className="flex items-start gap-3 rounded-xl border border-[var(--rz-border)] p-3"><span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${check.passed ? "bg-[var(--rz-green-soft)] text-[var(--rz-green)]" : "bg-[var(--rz-danger-soft)] text-[var(--rz-danger)]"}`}>{check.passed ? "✓" : "!"}</span><div><p className="text-sm font-semibold">{customerRuleLabel(check.rule)}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{check.rule === "Margin" ? (check.passed ? "Commercial guardrail passed." : "Commercial guardrail needs adjustment.") : check.detail}</p></div></div>)}</div>{!allChecksPass && <p role="alert" className="mt-4 text-sm text-[var(--rz-danger)]">Resolve every failed check before continuing.</p>}<div className="mt-6 flex flex-wrap gap-2"><button onClick={() => setStep(2)} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Back to edit</button><Button disabled={!canApprove} onClick={() => setStep(4)}>Continue to approval →</Button></div></section>
      </div>}

      {step === 4 && <section className="mx-auto max-w-3xl rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-6 md:p-9"><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-orange)]">Final review</p><h3 className="mt-3 font-display text-3xl font-semibold">Approve this bundle?</h3><p className="mt-3 text-sm leading-6 text-[var(--rz-muted)]">You are approving the current proposal for your shopping bag. A demo order may be recorded; no payment is collected.</p><div className="my-6 rounded-xl bg-[var(--rz-bg)] p-4"><div className="flex justify-between gap-3 text-sm"><span>{draft.name}</span><strong>{currentQuote ? money(currentQuote.totalCents) : "Quote unavailable"}</strong></div><p className="mt-2 text-xs text-[var(--rz-muted)]">{draft.items.length} product lines · Seller discount {currentQuote ? `${currentQuote.policy.appliedDiscountPct}% applied` : "pending"} · Budget {budgetCents !== null ? money(budgetCents) : "not set"}</p></div>{!canApprove && <p role="alert" className="mb-4 text-sm text-[var(--rz-danger)]">Approval is disabled because the quote, budget, stock, compatibility, or commercial policy checks are not passing.</p>}{approvalError && <p role="alert" className="mb-4 text-sm text-[var(--rz-danger)]">{approvalError}</p>}{approved && <p role="status" className="mb-4 rounded-xl bg-[var(--rz-green-soft)] p-4 text-sm text-[var(--rz-green)]">Bundle approved for your bag. Your cart is ready. Checkout is a demo order flow; no payment is collected.</p>}<div className="flex flex-wrap gap-3"><button onClick={() => setStep(3)} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Back to validation</button><Button disabled={!canApprove || approving || approved} onClick={() => void approveBundle()}>{approving ? "Approving…" : approved ? "Approved" : "Approve bundle & add to bag"}</Button></div></section>}

      <p className="mt-6 text-center text-xs text-[var(--rz-muted)]">{products.length > 0 && products.every(product => product.isSynthetic) ? "Synthetic demo catalog" : "Catalog data"} · Seller-rule quote validation · No payment or order is placed.</p>
    </div>
  </section>
}
