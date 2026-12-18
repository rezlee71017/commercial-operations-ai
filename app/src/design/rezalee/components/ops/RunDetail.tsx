import { useEffect, useMemo, useState } from "react"
import type { MerchantProduct, Proposal, RuleCheck, Run } from "../../types"
import { money, getBundleQuote, type BundleQuote } from "../../data/api"
import { Button, Modal, Photo } from "../shared/UI"
import { productFallback } from "../../data/productImages"

type ConfirmAction = "approve" | "reject" | null

type QuoteState = { key: string; status: "success"; value: BundleQuote } | { key: string; status: "error"; message: string }

const statusLabels: Record<Run["status"], string> = {
  running: "Running",
  needs_input: "Needs input",
  awaiting_approval: "Awaiting approval",
  rejected_by_policy: "Rejected by policy",
  approved: "Approved",
  executed: "Executed",
  rejected: "Rejected",
  failed: "Failed",
}

export default function RunDetail({ run, products, checks, onApprove, onReject, onRetry, onEditProposal }: {
  run: Run
  products: MerchantProduct[]
  checks: RuleCheck[]
  onApprove: (id: string, note: string) => void
  onReject: (id: string, note: string) => void
  onRetry: (id: string) => void
  onEditProposal: (id: string, proposal: Proposal) => void
}) {
  const [note, setNote] = useState("")
  const [draft, setDraft] = useState(run.proposal)
  const [addition, setAddition] = useState("")
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null)
  const [quoteState, setQuoteState] = useState<QuoteState | null>(null)

  const draftKey = useMemo(() => JSON.stringify({ items: draft.items, discountPct: draft.discountPct }), [draft.items, draft.discountPct])
  useEffect(() => {
    let active = true
    getBundleQuote(draft, products)
      .then(value => { if (active) setQuoteState({ key: draftKey, status: "success", value }) })
      .catch(() => { if (active) setQuoteState({ key: draftKey, status: "error", message: "The proposal quote could not be refreshed." }) })
    return () => { active = false }
  }, [draft, draftKey, products])

  const matchingQuoteState = quoteState?.key === draftKey ? quoteState : null
  const currentQuote = matchingQuoteState?.status === "success" ? matchingQuoteState.value : null
  const quoteLoading = matchingQuoteState === null
  const quoteError = matchingQuoteState?.status === "error" ? matchingQuoteState.message : ""
  const editable = run.status === "awaiting_approval"
  const passed = checks.every(check => check.passed)
  const dirty = JSON.stringify(draft) !== JSON.stringify(run.proposal)
  const validDraft = Number.isFinite(draft.discountPct) && draft.discountPct >= 0 && draft.discountPct <= 90 && draft.items.length >= 2 && draft.items.every(item => Number.isInteger(item.qty) && item.qty > 0) && new Set(draft.items.map(item => item.productId)).size === draft.items.length
  const canApprove = editable && passed && !dirty && Boolean(currentQuote && currentQuote.missingProductIds.length === 0 && !quoteError)
  const canReject = editable && !dirty
  const alreadyDecided = run.status === "executed" || run.status === "approved" || run.status === "rejected"
  const statusTone = run.status === "awaiting_approval" ? "bg-[var(--rz-green-soft)] text-[var(--rz-green)]" : run.status === "rejected_by_policy" || run.status === "failed" ? "bg-[var(--rz-danger-soft)] text-[var(--rz-danger)]" : alreadyDecided ? "bg-[var(--rz-bg)] text-[var(--rz-muted)]" : "bg-[var(--rz-orange-soft)] text-[var(--rz-orange)]"

  const confirmDecision = () => {
    if (confirmAction === "approve" && canApprove) onApprove(run.id, note)
    if (confirmAction === "reject" && canReject) onReject(run.id, note)
    setConfirmAction(null)
  }

  return <div className="grid gap-6 lg:grid-cols-[.75fr_1.25fr]">
    <section className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-6"><p className="text-xs uppercase tracking-widest text-[var(--rz-orange)]">{run.id}</p><h2 className="my-4 font-display text-2xl tracking-tight">{run.request}</h2><div className="flex flex-wrap items-center gap-2"><span className={`inline-flex rounded-full px-3 py-2 text-xs font-semibold ${statusTone}`}>{statusLabels[run.status]}</span>{alreadyDecided && <span className="rounded-full border border-[var(--rz-border)] px-3 py-2 text-xs text-[var(--rz-muted)]">Already decided</span>}</div><h3 className="mb-5 mt-8 text-lg">Recorded workflow</h3>{run.events.map((event, index) => <div key={`${event.step}-${index}`} className="border-l border-[var(--rz-orange)] pb-7 pl-5"><p className="text-sm font-medium">{event.status === "ok" ? "✓" : event.status === "failed" ? "×" : "…"} {event.step}</p><p className="mt-2 text-sm leading-6 text-[var(--rz-muted)]">{event.message}</p><time className="mt-2 block text-xs text-[var(--rz-muted)]">{new Date(event.at).toLocaleTimeString()}</time></div>)}<p className="text-xs leading-5 text-[var(--rz-muted)]">Only recorded local events are shown. No live external agent or fulfillment service is running.</p></section>

    <section className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-6">
      <p className="text-xs uppercase tracking-widest text-[var(--rz-orange)]">Action preview</p><h2 className="mb-3 mt-2 text-xl">{draft.name || "Proposed setup"}</h2><p className="mb-5 text-sm leading-6 text-[var(--rz-muted)]">{draft.explanation}</p>
      {draft.items.map(item => { const line = currentQuote?.items.find(entry => entry.product.id === item.productId); const product = line?.product; if (!currentQuote) return <div key={item.productId} className="border-t border-[var(--rz-border)] py-3 text-sm text-[var(--rz-muted)]">{quoteError || (quoteLoading ? `Loading quote for ${item.productId}…` : "Refreshing quote…")}</div>; if (!product) return <div key={item.productId} className="border-t border-[var(--rz-border)] py-3 text-sm text-[var(--rz-danger)]">Missing catalog item: {item.productId}</div>; return <div key={item.productId} className="flex flex-wrap items-center gap-3 border-t border-[var(--rz-border)] py-3"><Photo src={product.imageUrl} alt={product.name} fallbackSrc={productFallback(product.category)} className="h-12 w-12 rounded-lg" illustrative={false}/><span className="min-w-0 flex-1 text-sm">{product.name}<span className="mt-1 block text-xs text-[var(--rz-muted)]">{item.qty} × {money(line.unitPriceCents)}</span></span>{editable && <button aria-label={`Remove ${product.name} from proposal`} onClick={() => setDraft(current => ({ ...current, items: current.items.filter(entry => entry.productId !== product.id) }))} className="min-h-11 text-xs text-[var(--rz-muted)] underline">Remove</button>}</div> })}
      {editable && <><div className="mt-3 flex gap-2"><select aria-label="Product to add to proposal" value={addition} onChange={event => setAddition(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"><option value="">Add product…</option>{products.filter(product => product.stock > 0 && !draft.items.some(item => item.productId === product.id)).map(product => <option key={product.id} value={product.id}>{product.name}</option>)}</select><button disabled={!addition} onClick={() => { setDraft(current => ({ ...current, items: [...current.items, { productId: addition, qty: 1 }] })); setAddition("") }} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm disabled:opacity-40">Add</button></div><label className="my-4 flex items-center justify-between text-sm">Bundle discount %<input aria-label="Proposal discount" type="number" min="0" max="90" value={Number.isNaN(draft.discountPct) ? "" : draft.discountPct} onChange={event => setDraft(current => ({ ...current, discountPct: event.target.value === "" ? NaN : Number(event.target.value) }))} className="min-h-11 w-24 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"/></label>{dirty && <div><Button disabled={!validDraft} onClick={() => onEditProposal(run.id, draft)}>Save edits & revalidate</Button><p className="mt-2 text-xs text-[var(--rz-muted)]">Approval remains disabled until the saved proposal is revalidated.</p></div>}</>}

      <div className="my-5 flex justify-between border-y border-[var(--rz-border)] py-4 text-sm"><span>Customer bundle price</span><strong>{currentQuote && currentQuote.missingProductIds.length === 0 && Number.isFinite(draft.discountPct) ? money(currentQuote.totalCents) : "Quote unavailable"}</strong></div>
      <h3 className="mb-3 text-lg">Policy validation</h3>{checks.map(check => <div key={check.rule} className="border-t border-[var(--rz-border)] py-3"><p className={`text-sm font-medium ${check.passed ? "text-[var(--rz-green)]" : "text-[var(--rz-danger)]"}`}>{check.passed ? "✓ PASS" : "× FAIL"} · {check.rule}</p><p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">{check.detail}</p></div>)}
      {!passed && <p className="my-4 rounded-lg border border-[var(--rz-danger)] bg-[var(--rz-danger-soft)] p-4 text-sm text-[var(--rz-danger)]">Publishing blocked. Every policy check must pass before approval.</p>}
      {dirty && <p role="status" className="my-4 rounded-lg border border-[var(--rz-orange)] bg-[var(--rz-orange-soft)] p-4 text-sm text-[var(--rz-orange)]">There are unsaved edits. Save and revalidate before taking an approval action.</p>}
      {editable && <><label className="mb-2 mt-5 block text-sm" htmlFor={`note-${run.id}`}>Decision note · {note.length}/500</label><textarea id={`note-${run.id}`} value={note} onChange={event => setNote(event.target.value)} maxLength={500} className="min-h-24 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3 text-sm"/><div className="mt-4 flex flex-wrap gap-3"><Button disabled={!canApprove} onClick={() => setConfirmAction("approve")}>Approve & publish locally →</Button><Button disabled={!canReject} onClick={() => setConfirmAction("reject")} className="border border-[var(--rz-border)] bg-[var(--rz-bg)] text-[var(--rz-text)]">Reject proposal</Button></div><p className="mt-3 text-xs leading-5 text-[var(--rz-muted)]">Approval is disabled if any check fails or edits are unsaved. Publishing affects the local customer Bundle Studio only.</p></>}
      {run.status === "failed" && <div className="mt-5"><p className="mb-4 text-sm text-[var(--rz-muted)]">{run.events.find(event => event.status === "failed")?.message ?? "The workflow did not finish."} Retry sends the same request again.</p><Button onClick={() => onRetry(run.id)}>Retry evaluation</Button></div>}
      {run.status === "needs_input" && <p className="mt-5 rounded-lg border border-[var(--rz-orange)] bg-[var(--rz-orange-soft)] p-4 text-sm text-[var(--rz-orange)]">Needs input: submit a new Copilot request with a clearer goal, such as a remote-work bundle or creator kit.</p>}
      {run.status === "rejected_by_policy" && <p className="mt-5 rounded-lg border border-[var(--rz-danger)] bg-[var(--rz-danger-soft)] p-4 text-sm text-[var(--rz-danger)]">{passed ? "Previously rejected by policy. Current checks now pass; review the proposal before approving." : "Rejected by policy. Edit the proposal and save it to revalidate before approval."}</p>}
      {run.status === "running" && <p role="status" className="mt-5 text-sm text-[var(--rz-muted)]">This run is still in progress. Approval is unavailable until evaluation finishes.</p>}
      {alreadyDecided && <p role="status" className="mt-5 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-4 text-sm text-[var(--rz-muted)]">{run.status === "rejected" ? "Rejected by operator. No bundle was published." : "Published locally. The bundle is visible in the customer Bundle Studio."} This run is already decided; duplicate approval or rejection is disabled.</p>}
    </section>

    {confirmAction && <Modal title={confirmAction === "approve" ? "Confirm bundle approval" : "Confirm proposal rejection"} onClose={() => setConfirmAction(null)}><p className="my-5 text-sm">{confirmAction === "approve" ? "You are approving this proposal for local publication after policy validation." : "You are rejecting this proposal. This decision is final for this run."}</p><p className="mb-6 text-sm text-[var(--rz-muted)]">Run: {run.id}<br/>Status: {statusLabels[run.status]}<br/>Note: {note.trim() || "No operator note."}</p><div className="flex flex-wrap gap-3"><button onClick={() => setConfirmAction(null)} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Cancel</button><Button disabled={confirmAction === "approve" ? !canApprove : !canReject} onClick={confirmDecision}>{confirmAction === "approve" ? "Confirm approval" : "Confirm rejection"}</Button></div></Modal>}
  </div>
}
