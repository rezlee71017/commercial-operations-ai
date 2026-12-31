"use client"

import { useCallback, useEffect, useState } from "react"
import type { Action, ActionReport } from "../../../../core/actions"
import { withOperatorToken } from "@/core/operator-auth-client"
import { Badge, Button, Card } from "../shared/UI"

/** Suggestions computed from stock and sales. Nothing changes until the seller approves one. */
export default function ActionCenter({ operatorToken, onChanged }: { operatorToken: string; onChanged?: () => void }) {
  const [report, setReport] = useState<ActionReport | null>(null)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState("")

  const load = useCallback(async () => {
    const response = await fetch("/api/operator/actions", { headers: withOperatorToken({ Accept: "application/json" }, operatorToken), cache: "no-store" }).catch(() => null)
    const body = await response?.json().catch(() => null)
    if (!response?.ok) return setError(typeof body?.error === "string" ? body.error : "Actions could not be loaded.")
    setError("")
    setReport(body as ActionReport)
  }, [operatorToken])

  useEffect(() => { queueMicrotask(() => void load()) }, [load])

  const decide = async (action: Action, decision: "approve" | "reject") => {
    if (busy) return
    setBusy(action.id); setNotice("")
    const response = await fetch("/api/operator/actions", { method: "POST", headers: withOperatorToken({ "Content-Type": "application/json" }, operatorToken), body: JSON.stringify({ id: action.id, decision }) }).catch(() => null)
    const body = await response?.json().catch(() => null)
    setNotice(response?.ok ? `${decision === "approve" ? "Approved" : "Dismissed for 14 days"}: ${action.title}` : typeof body?.error === "string" ? body.error : "The decision was not saved.")
    await load()
    setBusy("")
    if (response?.ok && decision === "approve") onChanged?.()
  }

  return <Card className="mb-6 p-5 md:p-6" aria-label="Today's actions">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Today’s actions</h2>{report && report.syntheticShare > 0 && <Badge>{report.syntheticShare === 1 ? "Sample order history" : "Includes sample orders"}</Badge>}</div>
    {report?.dataThrough && <p className="mt-1 text-xs text-[var(--rz-muted)]">Sales through {report.dataThrough}. Forecast: {report.methodLabel}, mean error {report.meanError} units per product per day on the last 14 days.</p>}
    {error && <p role="alert" className="mt-3 text-sm text-[var(--rz-danger)]">{error}</p>}
    {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
    {!report && !error && <p className="mt-3 text-sm text-[var(--rz-muted)]">Checking stock and sales…</p>}
    {report && !report.actions.length && <p className="mt-3 text-sm text-[var(--rz-muted)]">Nothing needs a decision right now.</p>}
    <ul className="mt-4 grid gap-3 lg:grid-cols-2">{report?.actions.map(action => <li key={action.id} className="flex flex-col rounded-xl border border-[var(--rz-border)] p-4">
      <p className="text-[10px] uppercase tracking-wider text-[var(--rz-orange)]">{action.kind === "restock" ? "Restock" : "Slow stock"}</p>
      <h3 className="mt-1 text-sm font-semibold">{action.title}</h3>
      <p className="mt-1 text-xs">{action.evidence}</p>
      <p className="mt-1 flex-1 text-xs text-[var(--rz-muted)]">{action.effect}</p>
      <div className="mt-3 flex gap-2"><Button disabled={Boolean(busy)} onClick={() => void decide(action, "approve")}>Approve</Button><button type="button" disabled={Boolean(busy)} onClick={() => void decide(action, "reject")} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Dismiss</button></div>
    </li>)}</ul>
  </Card>
}
