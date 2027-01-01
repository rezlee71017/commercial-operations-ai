import { useEffect, useState } from "react"
import { withOperatorToken } from "@/core/operator-auth-client"
import type { StockOutlook } from "@/core/stock-outlook"

const box = "rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5"
const muted = "text-xs text-[var(--rz-muted)]"

/** compact: the Overview card with only the products that run out first. */
export default function StockOutlookPanel({ operatorToken, compact = false, onOpen }: { operatorToken: string; compact?: boolean; onOpen?: () => void }) {
  const [data, setData] = useState<StockOutlook | null>(null)
  const [failed, setFailed] = useState(false)
  const [all, setAll] = useState(false)
  useEffect(() => {
    let active = true
    fetch("/api/operator/forecast", { headers: withOperatorToken({}, operatorToken), cache: "no-store" })
      .then(async r => { if (!r.ok) throw new Error(); return r.json() })
      .then(body => { if (active) { setData(body); setFailed(false) } })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [operatorToken])
  if (failed) return <section className={`${box} mb-6`}><p className="text-sm">The stock outlook could not be loaded. An operator token may be needed (Approvals).</p></section>
  if (!data) return <section className={`${box} mb-6`}><p role="status" className={muted}>Calculating the stock outlook…</p></section>
  const urgent = data.rows.filter(r => r.daysLeft !== null && r.daysLeft <= 21).sort((a, b) => Number(b.sold30 > 0) - Number(a.sold30 > 0))
  const rows = compact ? urgent.slice(0, 5) : all ? data.rows : data.rows.slice(0, 15)
  const exportCsv = () => {
    const csv = ["product,stock,sold_30d,units_per_day,days_left,reorder", ...data.rows.map(r => [`"${r.name.replaceAll('"', '""')}"`, r.stock, r.sold30, r.dailyUnits, r.daysLeft ?? "", r.reorderQty].join(","))].join("\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
    const a = document.createElement("a"); a.href = url; a.download = "rezalee-reorder.csv"; a.click(); URL.revokeObjectURL(url)
  }
  return <section className={`${box} mb-6`}>
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{compact ? "Running out first" : "Stock forecast and reorder list"}</h2>
      {compact ? <button type="button" onClick={onOpen} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">{urgent.length} within 21 days · open forecast →</button> : <button type="button" onClick={exportCsv} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Export CSV</button>}</div>
    {!rows.length ? <p className="mt-3 text-sm">No product is expected to run out in the next 21 days.</p> :
      <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead className={muted}><tr><th className="py-2">Product</th><th>Stock</th><th>Sold, 30 days</th><th>Days left</th><th>Suggested reorder</th></tr></thead><tbody>
        {rows.map(r => <tr key={r.productId} className="border-t border-[var(--rz-border)]"><td className="py-2">{r.name}</td><td>{r.stock}</td><td>{r.sold30}</td><td className={r.daysLeft !== null && r.daysLeft <= 7 ? "font-semibold text-[var(--rz-danger)]" : ""}>{r.stock <= 0 ? "sold out" : r.daysLeft ?? "no sales"}</td><td>{r.reorderQty || "—"}</td></tr>)}
      </tbody></table></div>}
    {!compact && <>
      {data.rows.length > 15 && <button type="button" onClick={() => setAll(v => !v)} className="mt-2 min-h-9 text-xs underline">{all ? "Show fewer" : `Show all ${data.rows.length}`}</button>}
      <div className="mt-4 border-t border-[var(--rz-border)] pt-3"><h3 className="text-sm font-semibold">How good is the forecast?</h3>
        <ul className="mt-1 space-y-1 text-sm">{data.methods.map(m => <li key={m.id}>{m.label}: error {m.error.toFixed(3)} units a day{m.chosen ? " (used)" : ""}</li>)}<li className={muted}>Baseline “same as yesterday”: {data.naiveError.toFixed(3)}</li></ul>
        <p className={`mt-2 ${muted}`}>Error is the average miss per product per day on the last {data.testDays} days. Days left = stock ÷ forecast units a day. Reorder covers 14 days of delivery time plus 7 days of safety. Data through {data.dataThrough ?? "no orders yet"}; demo order history is synthetic.</p></div>
    </>}
  </section>
}
