"use client"

import { useEffect, useState } from "react"
import { withOperatorToken } from "@/core/operator-auth-client"
import { money } from "../../data/api"
import PythonCharts, { type ChartData } from "./PythonCharts"

type Data = Omit<ChartData, "categories" | "customers" | "forecast" | "inventory"> & {
  inventory: ChartData["inventory"]
  empty: boolean
  error?: string
  forecast: { method: string; next_7_days_cents: number; mae_cents: Record<string, number>; test_days: number } | null
  anomalies: { date: string; revenue_cents: number; z: number }[]
  categories: { category: string; revenue_cents: number; previous_cents: number; change_pct: number | null }[]
  customers: { points: ChartData["customers"]["points"]; silhouette: number | null; segments: { name: string; action: string; size: number; recency_days: number; orders: number; spend_cents: number }[] }
  actions: { title: string; evidence: string }[]
}
const box = "rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5"
const muted = "text-xs text-[var(--rz-muted)]"

export default function PythonInsights({ operatorToken }: { operatorToken: string }) {
  const [data, setData] = useState<Data | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let active = true
    fetch("/api/operator/intelligence", { headers: withOperatorToken({}, operatorToken) })
      .then(r => r.json()).catch(() => ({ error: "Could not load the analysis." }))
      .then(body => { if (active) setData(body) })
    return () => { active = false }
  }, [operatorToken, tick])

  const [question, setQuestion] = useState("")
  const [answer, setAnswer] = useState("")
  const [asking, setAsking] = useState(false)
  async function ask(text: string) {
    setQuestion(text); setAsking(true); setAnswer("")
    const body = await fetch("/api/operator/intelligence", { method: "POST", headers: withOperatorToken({ "Content-Type": "application/json" }, operatorToken), body: JSON.stringify({ question: text }) })
      .then(r => r.json()).catch(() => ({ error: "Could not reach the analyst." }))
    setAnswer(body.answer ?? body.error ?? "No answer."); setAsking(false)
  }
  if (!data) return <p role="status" className={box}>Running the Python analysis…</p>
  if (data.error || data.empty) return <div className={box}><p>{data.error ?? "No recorded orders yet."}</p><button type="button" onClick={() => { setData(null); setTick(tick + 1) }} className="mt-3 rounded-lg border border-[var(--rz-border)] px-3 py-2 text-sm">Retry</button></div>
  const f = data.forecast
  return <section className="mb-6 grid gap-4 lg:grid-cols-2">
    <div className="lg:col-span-2"><h2 className="text-xl font-semibold">Sales and customer intelligence</h2><p className={muted}>Computed in Python from recorded orders, including labelled sample history.</p></div>
    <div className={`${box} lg:col-span-2`}><h3 className="font-semibold">Ask your sales data</h3>
      <div className="mt-2 flex flex-wrap gap-2">{["What should I do today?", "Which categories are dropping?", "What should I reorder first?"].map(q => <button key={q} type="button" disabled={asking} onClick={() => void ask(q)} className="rounded-full border border-[var(--rz-border)] px-3 py-1 text-xs">{q}</button>)}</div>
      <form className="mt-3 flex gap-2" onSubmit={event => { event.preventDefault(); void ask(question) }}><input aria-label="Question about sales" value={question} onChange={event => setQuestion(event.target.value)} maxLength={500} className="min-w-0 flex-1 rounded-lg border border-[var(--rz-border)] bg-transparent px-3 py-2 text-sm" /><button type="submit" disabled={asking || question.trim().length < 3} className="rounded-lg bg-[var(--rz-orange)] px-4 text-sm font-semibold text-[var(--rz-bg)] disabled:opacity-50">{asking ? "Asking…" : "Ask"}</button></form>
      {answer && <p role="status" className="mt-3 whitespace-pre-wrap text-sm">{answer}</p>}</div>
    <div className={box}><h3 className="font-semibold">What to do next</h3>{data.actions.length ? data.actions.map(a => <div key={a.title} className="mt-3 border-t border-[var(--rz-border)] pt-2 text-sm"><strong>{a.title}</strong><p className={muted}>{a.evidence}</p></div>) : <p className="mt-2 text-sm">Nothing urgent.</p>}</div>
    <div className={box}><h3 className="font-semibold">Next 7 days</h3>{f ? <><p className="mt-2 text-3xl font-semibold">{money(f.next_7_days_cents)}</p><p className={muted}>Method: {f.method.replaceAll("_", " ")}. Average daily error over {f.test_days} days: {Object.entries(f.mae_cents).map(([k, v]) => `${k.replaceAll("_", " ")} ${money(v)}`).join(", ")}.</p></> : <p className="mt-2 text-sm">Not enough history.</p>}
      {data.anomalies.map(a => <p key={a.date} className="mt-2 text-sm">Unusual day {a.date}: {money(a.revenue_cents)}</p>)}</div>
    <div className={box}><h3 className="font-semibold">Categories, last 30 days</h3>{data.categories.map(c => <p key={c.category} className="mt-2 flex justify-between gap-3 text-sm"><span>{c.category}</span><span>{money(c.revenue_cents)} {c.change_pct === null ? "" : `(${c.change_pct > 0 ? "+" : ""}${c.change_pct}%)`}</span></p>)}</div>
    <div className={box}><h3 className="font-semibold">Customer clusters (simulated customers)</h3><p className={muted}>K-means on recency, frequency and spend. Silhouette {data.customers.silhouette ?? "n/a"}.</p>{data.customers.segments.map((s, i) => <div key={i} className="mt-3 border-t border-[var(--rz-border)] pt-2 text-sm"><strong>{s.name}: {s.size}</strong><p className={muted}>{s.recency_days} days since order, {s.orders} orders, {money(s.spend_cents)}. {s.action}.</p></div>)}</div>
    <PythonCharts data={data} />
  </section>
}
