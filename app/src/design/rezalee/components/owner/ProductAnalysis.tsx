import { useMemo, useState } from "react"
import type { MerchantProduct } from "../../types"
import { money } from "../../data/api"
import { abcClasses } from "../../data/crm"
import { sampleOrders } from "../../data/simulate"

const box = "rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-card)] p-5"
const notes = { A: ["Protect stock", "var(--rz-violet)"], B: ["Grow with bundles", "var(--rz-amber)"], C: ["Review price or placement", "var(--rz-pink)"] } as const

export default function ProductAnalysis({ products }: { products: MerchantProduct[] }) {
  const [now] = useState(() => Date.now())
  const rows = useMemo(() => abcClasses(products.map(p => p.id), sampleOrders(products, now), now), [products, now])
  const total = rows.reduce((sum, row) => sum + row.revenueCents, 0) || 1
  const [klass, setKlass] = useState<"A" | "B" | "C">("A")
  const names = new Map(products.map(p => [p.id, p.name]))
  const list = rows.filter(row => row.klass === klass)
  return <section className={`${box} mb-6`} aria-labelledby="abc-title">
    <h2 id="abc-title" className="text-lg font-semibold">Where revenue comes from (ABC analysis)</h2>
    <p className="mt-1 text-xs text-[var(--rz-muted)]">Simulated sample orders, last 90 days. A: first 80% of revenue. B: next 15%. C: the rest.</p>
    <div className="mt-4 grid gap-3 sm:grid-cols-3">{(["A", "B", "C"] as const).map(id => {
      const members = rows.filter(row => row.klass === id)
      return <button key={id} type="button" aria-pressed={klass === id} onClick={() => setKlass(id)} className="rounded-xl border border-[var(--rz-border)] border-t-4 p-4 text-left aria-pressed:bg-[var(--rz-soft)]" style={{ borderTopColor: notes[id][1] }}>
        <span className="text-sm font-semibold">Class {id} · {members.length} products</span><span className="mt-1 block text-2xl font-semibold">{Math.round(members.reduce((sum, row) => sum + row.revenueCents, 0) / total * 100)}%</span><span className="block text-xs text-[var(--rz-muted)]">{notes[id][0]}</span>
      </button>
    })}</div>
    <ul className="mt-4 divide-y divide-[var(--rz-border)] text-sm">{(klass === "C" ? [...list].reverse() : list).slice(0, 8).map(row => <li key={row.productId} className="flex justify-between gap-3 py-2"><span>{names.get(row.productId)}</span><span className="text-[var(--rz-muted)]">{row.units} units · {money(row.revenueCents)}</span></li>)}</ul>
  </section>
}
