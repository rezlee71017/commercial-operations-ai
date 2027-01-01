import { useMemo, useState } from "react"
import type { MerchantProduct } from "../../types"
import { CartesianGrid, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts"
import ChartBox from "../shared/ChartBox"
import { withOperatorToken } from "../../../../core/operator-auth-client"
import { money } from "../../data/api"
import CampaignPlanner from "./CampaignPlanner"
import { playbook, simulatedCustomers, type Segment } from "../../data/crm"
import { sampleOrders } from "../../data/simulate"

const box = "rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-card)]"
const tone: Record<Segment, string> = { Champions: "var(--rz-violet)", Loyal: "var(--rz-green)", New: "var(--rz-cyan)", "At risk": "var(--rz-orange)", Lapsed: "var(--rz-pink)", Occasional: "var(--rz-amber)" }

export default function CustomerSegments({ products, rules, operatorToken }: { operatorToken?: Parameters<typeof withOperatorToken>[1]; products: MerchantProduct[]; rules: { minMarginPct: number; maxDiscountPct: number } }) {
  const [discount, setDiscount] = useState(10)
  const [now] = useState(() => Date.now())
  const rows = useMemo(() => simulatedCustomers(sampleOrders(products, now), now), [products, now])
  const [segment, setSegment] = useState<Segment>("At risk")
  const list = rows.filter(row => row.segment === segment)
  const safe = products.filter(p => { const price = p.priceCents * (1 - discount / 100); return p.costCents > 0 && price > 0 && ((price - p.costCents) / price) * 100 >= rules.minMarginPct })
  const allowed = discount <= rules.maxDiscountPct
  const [first, setFirst] = useState("")
  const [second, setSecond] = useState("")
  const [status, setStatus] = useState("")
  const [live, setLive] = useState<string[]>([])
  const pair = [first, second].filter(id => safe.some(p => p.id === id))
  const decide = async (action: "approve" | "withdraw") => {
    const items = (action === "withdraw" ? live : pair).map(productId => ({ productId, qty: 1 }))
    const response = await fetch("/api/operator/offers", { method: "POST", headers: withOperatorToken({ "Content-Type": "application/json" }, operatorToken ?? ""), body: JSON.stringify({ action, name: `${segment} win-back pack`, items, discountPct: discount }) }).catch(() => null)
    if (!response?.ok) { setStatus((await response?.json().catch(() => null))?.error ?? "Could not save the offer."); return }
    setLive(action === "approve" ? pair : [])
    setStatus(action === "approve" ? "Published. Reload the store to see it." : "Withdrawn.")
  }
  return <section className="space-y-5">
    <div><h2 className="text-xl font-semibold">Customer segments</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">Simulated customers built from sample orders. No real customer data is collected. Segments use recency and number of orders.</p></div>
    <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Segments">{(Object.keys(playbook) as Segment[]).map(name => {
      const members = rows.filter(row => row.segment === name)
      return <button key={name} type="button" aria-pressed={segment === name} onClick={() => setSegment(name)} className={`${box} border-l-4 p-4 text-left aria-pressed:bg-[var(--rz-soft)]`} style={{ borderLeftColor: tone[name] }}>
        <span className="text-sm font-semibold">{name}</span><span className="mt-1 block text-2xl font-semibold">{members.length}</span><span className="block text-xs text-[var(--rz-muted)]">{money(members.reduce((sum, row) => sum + row.spentCents, 0))} spent</span>
      </button>
    })}</div>
    <div className={`${box} p-5`}><h3 className="font-semibold">Recency and spend: {segment} highlighted</h3>
      <ChartBox height={240}><ScatterChart><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" dataKey="recencyDays" name="Days since order" /><YAxis type="number" dataKey="spent" name="Spent (USD)" /><Tooltip />
        <Scatter data={rows.filter(r => r.segment !== segment).map(r => ({ ...r, spent: r.spentCents / 100 }))} fill="var(--rz-muted)" fillOpacity={0.35} />
        <Scatter data={list.map(r => ({ ...r, spent: r.spentCents / 100 }))} fill={tone[segment]} />
      </ScatterChart></ChartBox></div>
    <div key={segment} className={`${box} rz-fade p-5`}>
      <h3 className="font-semibold">{segment}: what to do next</h3><p className="mt-1 text-sm">{playbook[segment].action}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">Rule: {playbook[segment].rule}.</p>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm"><thead className="text-xs text-[var(--rz-muted)]"><tr><th className="py-2">Customer</th><th>Orders</th><th>Spent</th><th>Days since last order</th><th>Buys most</th></tr></thead><tbody>{list.slice(0, 10).map(row => <tr key={row.id} className="border-t border-[var(--rz-border)]"><td className="py-2">{row.id}</td><td>{row.orders}</td><td>{money(row.spentCents)}</td><td>{row.recencyDays}</td><td className="text-xs">{products.find(p => p.id === Object.entries(row.bought).sort((a, b) => b[1] - a[1])[0]?.[0])?.name ?? "—"}</td></tr>)}</tbody></table></div>
      <div className="mt-4 border-t border-[var(--rz-border)] pt-4 text-sm">
        <label className="font-semibold">Test a campaign discount for this group: {discount}%<input type="range" min="1" max="50" value={discount} onChange={e => setDiscount(Number(e.target.value))} className="mt-2 block w-full max-w-sm" /></label>
        <p role="status" className="mt-2">{allowed ? `${safe.length} of ${products.length} products keep at least ${rules.minMarginPct}% margin.` : `Blocked: the store limit is ${rules.maxDiscountPct}%.`}</p>
        <div className="mt-3 flex flex-wrap gap-2">{([[first, setFirst, "First product"], [second, setSecond, "Second product"]] as const).map(([value, set, label]) => <select key={label} aria-label={label} value={value} onChange={e => set(e.target.value)} className="min-h-10 max-w-xs rounded-lg border border-[var(--rz-border)] bg-[var(--rz-card)] px-2"><option value="">{label}</option>{safe.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>)}
          <button type="button" disabled={!allowed || pair.length < 2 || first === second} onClick={() => void decide("approve")} className="min-h-10 rounded-lg bg-[var(--rz-orange)] px-4 font-semibold text-[var(--rz-bg)] disabled:opacity-40">Approve and publish pack</button>
          {live.length > 0 && <button type="button" onClick={() => void decide("withdraw")} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-4">Withdraw</button>}</div>
        {status && <p role="status" className="mt-2">{status}</p>}
        <p className="mt-1 text-xs text-[var(--rz-muted)]">Publishing shows the pack to every shopper, not only this group. Store rules are checked again on save.</p>
      </div>
      {list.length > 10 && <p className="mt-2 text-xs text-[var(--rz-muted)]">Top 10 of {list.length} by spend.</p>}
    </div>
    <CampaignPlanner key={`campaign-${segment}`} segment={segment} members={list} products={products} rules={rules} operatorToken={operatorToken} />
  </section>
}
