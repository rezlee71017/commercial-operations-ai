"use client"

import { useCallback, useEffect, useState } from "react"
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, Treemap, XAxis, YAxis } from "recharts"
import { withOperatorToken } from "../../../../core/operator-auth-client"
import type { MerchantProduct } from "../../types"
import { send, useStats, type Post } from "../shared/Community"

type Row = { createdAt: string; totalCents: number; items: Array<{ productId: string; qty: number }> }
const panel = "rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4"
const colors = ["var(--rz-chart-1)", "var(--rz-chart-2)", "var(--rz-violet)", "var(--rz-amber)", "var(--rz-pink)", "var(--rz-cyan)"]
const tick = { fontSize: 10 }

function Chart({ title, note, tall, children }: { title: string; note: string; tall?: boolean; children: React.ReactElement }) {
  return <div className={panel}><h3 className="text-sm font-semibold">{title}</h3><p className="text-xs text-[var(--rz-muted)]">{note}</p><div className={`mt-3 ${tall ? "h-[420px]" : "h-64"}`}><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div></div>
}

/** Extra charts over the same orders the dashboard shows, plus catalog and rating data. */
export function SellerCharts({ orders, products }: { orders: Row[]; products: MerchantProduct[] }) {
  const stats = useStats()
  const byId = new Map(products.map(p => [p.id, p]))
  const sum = <T,>(rows: T[], key: (r: T) => string, value: (r: T) => number) => {
    const map = new Map<string, number>()
    for (const r of rows) map.set(key(r), (map.get(key(r)) ?? 0) + value(r))
    return [...map].map(([name, v]) => ({ name, v }))
  }
  const lines = orders.flatMap(o => o.items).flatMap(l => { const p = byId.get(l.productId); return p ? [{ p, qty: l.qty }] : [] })
  const revenue = sum(lines, l => l.p.category, l => l.qty * l.p.priceCents / 100).sort((a, b) => b.v - a.v)
  const margin = sum(lines, l => l.p.category, l => l.qty * (l.p.priceCents - (l.p.costCents ?? l.p.priceCents)) / 100).sort((a, b) => b.v - a.v)
  const brands = sum(lines, l => l.p.brand, l => l.qty).sort((a, b) => b.v - a.v).slice(0, 8)
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
  const weekday = days.map((name, i) => ({ name, v: orders.filter(o => new Date(o.createdAt).getDay() === i).length }))
  const hours = Array.from({ length: 24 }, (_, h) => ({ name: `${h}`, v: orders.filter(o => new Date(o.createdAt).getHours() === h).length }))
  const byTime = [...orders].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
  const cumulative = byTime.map((o, i) => ({ name: new Date(o.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }), v: byTime.slice(0, i + 1).reduce((a, r) => a + r.totalCents, 0) / 100 }))
  const bands = (values: number[], edges: number[]) => edges.map((low, i) => ({ name: edges[i + 1] ? `$${low}-${edges[i + 1]}` : `$${low}+`, v: values.filter(v => v >= low && v < (edges[i + 1] ?? Infinity)).length }))
  const orderValues = bands(orders.map(o => o.totalCents / 100), [0, 100, 250, 500, 1000, 2000])
  const prices = bands(products.map(p => p.priceCents / 100), [0, 25, 50, 100, 250, 500, 1000])
  const stock = sum(products, p => p.category, p => p.stock).sort((a, b) => b.v - a.v)
  const rating = [1, 2, 3, 4].map(n => ({ name: `${n}-${n + 1}★`, v: stats.filter(s => s.avg >= n && (n === 4 ? s.avg <= 5 : s.avg < n + 1)).length }))
  const scatter = stats.flatMap(s => { const p = byId.get(s.id); return p ? [{ price: p.priceCents / 100, rating: Number(s.avg.toFixed(2)), name: p.name }] : [] })
  const bars = (data: Array<{ name: string; v: number }>, label: string, across = false, color: number | "each" = 0) => <BarChart data={data} layout={across ? "vertical" : "horizontal"}><CartesianGrid strokeDasharray="3 3" />{across ? <><XAxis type="number" tick={tick} /><YAxis type="category" dataKey="name" width={180} interval={0} tick={tick} /></> : <><XAxis dataKey="name" tick={tick} /><YAxis tick={tick} allowDecimals={false} /></>}<Tooltip /><Bar dataKey="v" name={label} radius={3} fill={colors[color === "each" ? 0 : color]}>{color === "each" && data.map((d, i) => <Cell key={d.name} fill={colors[i % colors.length]} />)}</Bar></BarChart>
  return <div className="grid gap-4 xl:grid-cols-2">
    <Chart title="Revenue by category" note="List price of units sold, before discounts"><Treemap data={revenue.map((r, i) => ({ name: r.name, size: r.v, fill: colors[i % colors.length] }))} dataKey="size" nameKey="name" stroke="var(--rz-surface)"><Tooltip /></Treemap></Chart>
    <Chart tall title="Gross margin by category" note="Price minus cost, before discounts">{bars(margin, "USD", true, "each")}</Chart>
    <Chart title="Cumulative revenue" note="Running total in the period"><AreaChart data={cumulative}><XAxis dataKey="name" tick={tick} minTickGap={30} /><YAxis tick={tick} /><Tooltip /><Area dataKey="v" name="USD" stroke={colors[2]} fill={colors[2]} fillOpacity={0.2} /></AreaChart></Chart>
    <Chart title="Top brands" note="Units sold"><PieChart><Pie data={brands} dataKey="v" nameKey="name" innerRadius={45} outerRadius={85} label={tick}>{brands.map((b, i) => <Cell key={b.name} fill={colors[i % colors.length]} />)}</Pie><Tooltip /></PieChart></Chart>
    <Chart title="Orders by weekday" note="When people buy">{bars(weekday, "Orders", false, 2)}</Chart>
    <Chart title="Orders by hour" note="Your local time"><LineChart data={hours}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={tick} /><YAxis tick={tick} allowDecimals={false} /><Tooltip /><Line dataKey="v" name="Orders" stroke={colors[1]} /></LineChart></Chart>
    <Chart title="Order value spread" note="Number of orders per band">{bars(orderValues, "Orders", false, 3)}</Chart>
    <Chart title="Catalog price spread" note="Number of products per band">{bars(prices, "Products", false, 4)}</Chart>
    <Chart tall title="Stock by category" note="Units on hand">{bars(stock, "Units", true, "each")}</Chart>
    <Chart title="Rating spread" note="Products by average rating, includes sample reviews">{bars(rating, "Products", false, 3)}</Chart>
    <Chart title="Price and rating" note="One dot per product"><ScatterChart><CartesianGrid /><XAxis type="number" dataKey="price" name="Price USD" tick={tick} /><YAxis type="number" dataKey="rating" name="Rating" domain={[1, 5]} tick={tick} /><Tooltip /><Scatter data={scatter} fill={colors[5]} /></ScatterChart></Chart>
  </div>
}

/** Questions and low ratings waiting for a seller answer. */
export function SellerInbox({ token, products }: { token: string; products: MerchantProduct[] }) {
  const [data, setData] = useState<{ open: Post[]; openCount: number; signals: Record<string, number> } | null>(null)
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const [error, setError] = useState("")
  const load = useCallback(() => fetch("/api/community?inbox", { headers: withOperatorToken({}, token), cache: "no-store" }).then(r => (r.ok ? r.json() : Promise.reject())).then(setData).catch(() => setError("The inbox could not be loaded. Check the operator token.")), [token])
  useEffect(() => { void load() }, [load])
  const act = async (body: object) => { try { await send(body, token); setError(""); await load() } catch (e) { setError(e instanceof Error ? e.message : "Could not save.") } }
  return <div className={panel}>
    <h3 className="text-sm font-semibold">Customer inbox {data ? `(${data.openCount} waiting)` : ""}</h3>
    {data && Object.keys(data.signals).length > 0 && <p className="mt-1 text-xs text-[var(--rz-muted)]">Why shoppers said “not interested”: {Object.entries(data.signals).map(([k, v]) => `${k} ${v}`).join(", ")}</p>}
    {error && <p role="alert" className="mt-2 text-xs text-[var(--rz-danger)]">{error}</p>}
    <ul className="mt-3 max-h-96 space-y-2 overflow-y-auto">{data?.open.map(p => <li key={p.id} className="rounded-xl border border-[var(--rz-border)] p-3 text-sm">
      <p className="text-xs text-[var(--rz-muted)]">{products.find(x => x.id === p.productId)?.name ?? "Store"} · {p.author}{p.isSample ? " · Sample" : ""}{p.rating ? ` · ${p.rating}★` : ""}</p>
      <p>{p.body}</p>
      <div className="mt-2 flex flex-wrap gap-2"><input aria-label="Seller reply" className="min-h-9 flex-1 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm" value={drafts[p.id] ?? ""} onChange={e => setDrafts({ ...drafts, [p.id]: e.target.value })} placeholder="Reply as seller" />
        <button className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs" disabled={(drafts[p.id] ?? "").trim().length < 2} onClick={() => void act({ action: "post", type: "reply", asSeller: true, productId: p.productId, parentId: p.id, author: "Rezalee", body: drafts[p.id] })}>Reply</button>
        <button className="min-h-9 rounded-lg px-3 text-xs underline" onClick={() => void act({ action: "hide", postId: p.id })}>Hide</button></div>
    </li>)}</ul>
  </div>
}
