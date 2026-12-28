"use client"

import type { ReactElement } from "react"
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts"

export type ChartData = {
  daily: { date: string; revenue_cents: number }[]
  categories: { category: string; revenue_cents: number; previous_cents: number }[]
  forecast: { mae_cents: Record<string, number> } | null
  customers: { segments: { name: string; size: number }[]; points: { recency_days: number; spend_cents: number; segment: string }[] }
  inventory: { name: string; days_cover: number }[]
}

const colors = ["var(--rz-violet)", "var(--rz-orange)", "var(--rz-cyan)", "var(--rz-pink)", "var(--rz-amber)", "var(--rz-green)", "var(--rz-muted)", "var(--rz-danger)"]
const usd = (cents: number) => Math.round(cents / 100)

function Panel({ title, wide, children }: { title: string; wide?: boolean; children: ReactElement }) {
  return <figure className={`min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 ${wide ? "lg:col-span-2" : ""}`}>
    <figcaption className="mb-3 text-sm font-semibold">{title}</figcaption>
    <ResponsiveContainer width="100%" height={260} minWidth={0} initialDimension={{ width: 520, height: 260 }}>{children}</ResponsiveContainer>
  </figure>
}

export default function PythonCharts({ data }: { data: ChartData }) {
  const categories = data.categories.map(c => ({ name: c.category, "Last 30 days": usd(c.revenue_cents), "30 days before": usd(c.previous_cents) }))
  return <>
    <Panel title="Daily revenue, USD" wide><AreaChart data={data.daily.map(d => ({ date: d.date.slice(5), Revenue: usd(d.revenue_cents) }))}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" minTickGap={30} /><YAxis /><Tooltip /><Area dataKey="Revenue" stroke={colors[0]} fill={colors[0]} fillOpacity={0.25} /></AreaChart></Panel>
    <Panel title="Category revenue against the previous period, USD" wide><BarChart data={categories}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" interval={0} tick={{ fontSize: 10 }} /><YAxis /><Tooltip /><Legend /><Bar dataKey="30 days before" fill={colors[6]} /><Bar dataKey="Last 30 days" fill={colors[1]} /></BarChart></Panel>
    <Panel title="Revenue share, last 30 days"><PieChart><Pie data={categories} dataKey="Last 30 days" nameKey="name" innerRadius={55} outerRadius={90}>{categories.map((c, i) => <Cell key={c.name} fill={colors[i % colors.length]} />)}</Pie><Tooltip /><Legend wrapperStyle={{ fontSize: 11 }} /></PieChart></Panel>
    <Panel title="Forecast error by method, USD"><BarChart data={Object.entries(data.forecast?.mae_cents ?? {}).map(([name, v]) => ({ name: name.replaceAll("_", " "), Error: usd(v) }))}><XAxis dataKey="name" /><YAxis /><Tooltip /><Bar dataKey="Error" fill={colors[2]} /></BarChart></Panel>
    <Panel title="Days of stock left"><BarChart layout="vertical" data={data.inventory.map(p => ({ name: p.name, Days: p.days_cover }))}><XAxis type="number" /><YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 10 }} /><Tooltip /><Bar dataKey="Days" fill={colors[3]} /></BarChart></Panel>
    <Panel title="Simulated customers: recency and spend (USD)"><ScatterChart><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" dataKey="days" name="Days since order" /><YAxis type="number" dataKey="spend" name="Spend" /><Tooltip /><Legend />{data.customers.segments.map((s, i) => <Scatter key={s.name} name={s.name} fill={colors[i % colors.length]} data={data.customers.points.filter(p => p.segment === s.name).map(p => ({ days: p.recency_days, spend: usd(p.spend_cents) }))} />)}</ScatterChart></Panel>
  </>
}
