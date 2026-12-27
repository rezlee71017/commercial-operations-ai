import { useMemo, useState } from "react"
import type { MerchantProduct } from "../../types"
import { money } from "../../data/api"
import { playbook, simulatedCustomers, type Segment } from "../../data/crm"
import { sampleOrders } from "../../data/simulate"

const box = "rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-card)]"
const tone: Record<Segment, string> = { Champions: "var(--rz-violet)", Loyal: "var(--rz-green)", New: "var(--rz-cyan)", "At risk": "var(--rz-orange)", Lapsed: "var(--rz-pink)", Occasional: "var(--rz-amber)" }

export default function CustomerSegments({ products, rules }: { products: MerchantProduct[]; rules: { minMarginPct: number; maxDiscountPct: number } }) {
  const [discount, setDiscount] = useState(10)
  const [now] = useState(() => Date.now())
  const rows = useMemo(() => simulatedCustomers(sampleOrders(products, now), now), [products, now])
  const [segment, setSegment] = useState<Segment>("At risk")
  const list = rows.filter(row => row.segment === segment)
  const safe = products.filter(p => { const price = p.priceCents * (1 - discount / 100); return p.costCents > 0 && price > 0 && ((price - p.costCents) / price) * 100 >= rules.minMarginPct })
  const allowed = discount <= rules.maxDiscountPct
  return <section className="space-y-5">
    <div><h2 className="text-xl font-semibold">Customer segments</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">Simulated customers built from sample orders. No real customer data is collected. Segments use recency and number of orders.</p></div>
    <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Segments">{(Object.keys(playbook) as Segment[]).map(name => {
      const members = rows.filter(row => row.segment === name)
      return <button key={name} type="button" aria-pressed={segment === name} onClick={() => setSegment(name)} className={`${box} border-l-4 p-4 text-left aria-pressed:bg-[var(--rz-soft)]`} style={{ borderLeftColor: tone[name] }}>
        <span className="text-sm font-semibold">{name}</span><span className="mt-1 block text-2xl font-semibold">{members.length}</span><span className="block text-xs text-[var(--rz-muted)]">{money(members.reduce((sum, row) => sum + row.spentCents, 0))} spent</span>
      </button>
    })}</div>
    <div key={segment} className={`${box} rz-fade p-5`}>
      <h3 className="font-semibold">{segment}: what to do next</h3><p className="mt-1 text-sm">{playbook[segment].action}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">Rule: {playbook[segment].rule}.</p>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm"><thead className="text-xs text-[var(--rz-muted)]"><tr><th className="py-2">Customer</th><th>Orders</th><th>Spent</th><th>Days since last order</th></tr></thead><tbody>{list.slice(0, 10).map(row => <tr key={row.id} className="border-t border-[var(--rz-border)]"><td className="py-2">{row.id}</td><td>{row.orders}</td><td>{money(row.spentCents)}</td><td>{row.recencyDays}</td></tr>)}</tbody></table></div>
      <div className="mt-4 border-t border-[var(--rz-border)] pt-4 text-sm">
        <label className="font-semibold">Test a campaign discount for this group: {discount}%<input type="range" min="1" max="50" value={discount} onChange={e => setDiscount(Number(e.target.value))} className="mt-2 block w-full max-w-sm" /></label>
        <p role="status" className="mt-2">{allowed ? `${safe.length} of ${products.length} products keep at least ${rules.minMarginPct}% margin.` : `Blocked: the store limit is ${rules.maxDiscountPct}%.`}</p>
        <p className="mt-1 text-xs text-[var(--rz-muted)]">Check only. It does not create or activate a promotion.</p>
      </div>
      {list.length > 10 && <p className="mt-2 text-xs text-[var(--rz-muted)]">Top 10 of {list.length} by spend.</p>}
    </div>
  </section>
}
