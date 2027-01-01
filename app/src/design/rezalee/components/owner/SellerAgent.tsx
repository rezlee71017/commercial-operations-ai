"use client"

import { useState, type FormEvent } from "react"
import type { AgentAnswer } from "../../../../core/seller-agent"
import type { SellerProposal } from "../../../../core/seller-tools"
import { withOperatorToken } from "@/core/operator-auth-client"
import { Badge, Button, Card } from "../shared/UI"

const examples = ["Which products should I promote next week?", "How were sales in the last 30 days?", "What might run out of stock?", "Which products could I bundle?", "What are shoppers missing?"]

const windowFrom = (days: number) => { const start = Date.now(); return { startsAt: new Date(start).toISOString(), endsAt: new Date(start + days * 86_400_000).toISOString() } }

/** Asks the read-only seller agent. A proposal becomes real only through the existing approval screens. */
export default function SellerAgent({ operatorToken, onProposed }: { operatorToken: string; onProposed: (kind: SellerProposal["kind"]) => void }) {
  const [question, setQuestion] = useState("")
  const [answer, setAnswer] = useState<AgentAnswer | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<Record<string, string>>({})
  const headers = () => withOperatorToken({ "Content-Type": "application/json" }, operatorToken)

  const ask = async (text: string) => {
    if (busy || text.trim().length < 2) return
    setBusy(true); setError(""); setQuestion(text)
    const response = await fetch("/api/operator/assistant", { method: "POST", headers: headers(), body: JSON.stringify({ question: text.trim() }) }).catch(() => null)
    const body = await response?.json().catch(() => null)
    if (response?.ok) { setAnswer(body as AgentAnswer); setSent({}) }
    else setError(typeof body?.error === "string" ? body.error : "The agent could not be reached.")
    setBusy(false)
  }
  const send = async (key: string, proposal: SellerProposal) => {
    if (busy) return
    setBusy(true)
    const { startsAt, endsAt } = windowFrom(proposal.kind === "promotion" ? proposal.days : 0)
    const [url, payload] = proposal.kind === "promotion"
      ? ["/api/operator/promotions", { action: "create", name: proposal.name, productIds: proposal.productIds, discountPct: proposal.discountPct, startsAt, endsAt }]
      : ["/api/operator/proposals", { name: proposal.name, productIds: proposal.productIds }]
    const response = await fetch(url as string, { method: "POST", headers: headers(), body: JSON.stringify(payload) }).catch(() => null)
    const body = await response?.json().catch(() => null)
    setSent(current => ({ ...current, [key]: response?.ok ? "" : typeof body?.error === "string" ? body.error : "Not saved." }))
    setBusy(false)
  }

  return <section className="space-y-5">
    <Card className="p-5 md:p-6">
      <h2 className="text-xl font-semibold">Seller Intelligence Agent</h2>
      <p className="mt-1 text-sm text-[var(--rz-muted)]">Reads your sales, stock, demand and rules. It cannot change anything: you send a proposal and then approve it.</p>
      <form onSubmit={(event: FormEvent) => { event.preventDefault(); void ask(question) }} className="mt-4 flex flex-wrap gap-2">
        <input aria-label="Question for the seller agent" value={question} maxLength={500} onChange={event => setQuestion(event.target.value)} placeholder="Ask about sales, stock, promotions…" className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] px-4 text-sm" />
        <Button disabled={busy || question.trim().length < 2}>{busy ? "Working…" : "Ask"}</Button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2">{examples.map(text => <button key={text} type="button" disabled={busy} onClick={() => void ask(text)} className="min-h-9 rounded-full border border-[var(--rz-border)] px-3 text-xs text-[var(--rz-muted)]">{text}</button>)}</div>
      {error && <p role="alert" className="mt-3 text-sm text-[var(--rz-danger)]">{error}</p>}
    </Card>
    {answer && <>
      <Card className="p-5" aria-live="polite">
        <Badge>{answer.mode === "model" ? "Written by a language model from store data" : "Rule-based answer, no language model"}</Badge>
        <p className="mt-3 text-sm leading-6">{answer.answer}</p>
        {answer.note && <p className="mt-2 text-xs text-[var(--rz-muted)]">{answer.note}</p>}
      </Card>
      {answer.results.map(result => <Card key={result.title} className="p-5">
        <h3 className="font-semibold">{result.title}</h3>
        {result.rows.length > 0 && <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm tabular-nums"><thead className="text-xs text-[var(--rz-muted)]"><tr>{result.columns.map(c => <th key={c} className="py-2 pr-3 font-medium">{c}</th>)}{result.proposals.length > 0 && <th><span className="sr-only">Action</span></th>}</tr></thead>
          <tbody>{result.rows.map((row, index) => {
            const proposal = result.proposals[index]
            const key = `${result.tool}-${index}`
            return <tr key={key} className="border-t border-[var(--rz-border)] align-top">{row.map((cell, i) => <td key={i} className="py-2 pr-3">{cell}</td>)}{proposal && <td className="py-2 text-right">{sent[key] === "" ? <button type="button" onClick={() => onProposed(proposal.kind)} className="min-h-9 whitespace-nowrap text-xs font-semibold text-[var(--rz-success)] underline">Review and approve →</button> : <button type="button" disabled={busy} onClick={() => void send(key, proposal)} className="min-h-9 whitespace-nowrap rounded-lg border border-[var(--rz-orange)] px-3 text-xs">Send for approval</button>}{sent[key] && <p role="alert" className="mt-1 text-xs text-[var(--rz-danger)]">{sent[key]}</p>}</td>}</tr>
          })}</tbody></table></div>}
        {result.notes.map(note => <p key={note} className="mt-2 text-xs text-[var(--rz-muted)]">{note}</p>)}
      </Card>)}
    </>}
  </section>
}
