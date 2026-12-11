"use client";

import { useMemo, useState } from "react";
import type { MerchantProduct, Run } from "../../types";
import { buildInventoryAnalytics, buildRunStatusAnalytics } from "../../data/analytics";
import { money, orders } from "../../data/api";
import { Photo } from "../shared/UI";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type RunRange = "all" | "24h" | "7d" | "30d";
type HealthStatus = "Healthy" | "Low stock" | "Out of stock";

function stockStatus(product: MerchantProduct): HealthStatus {
  if (product.stock <= 0) return "Out of stock";
  if (product.stock <= 5) return "Low stock";
  return "Healthy";
}

export default function AnalyticsPanel({ products, runs, synthetic = true }: { products: MerchantProduct[]; runs: Run[]; synthetic?: boolean }) {
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [runRange, setRunRange] = useState<RunRange>("7d");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<HealthStatus | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [capturedAt] = useState(() => Date.now());
  const inventory = buildInventoryAnalytics(products);
  const categoryOptions = inventory.categories.map(item => item.category);
  const visibleCategories = categoryFilter === "All"
    ? inventory.categories
    : inventory.categories.filter(item => item.category === categoryFilter);
  const filteredRuns = useMemo(() => {
    if (runRange === "all") return runs;
    const duration = runRange === "24h" ? 24 * 60 * 60 * 1000 : runRange === "7d" ? 7 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
    const cutoff = capturedAt - duration;
    return runs.filter(run => {
      const created = new Date(run.createdAt).getTime();
      return Number.isFinite(created) && created >= cutoff;
    });
  }, [capturedAt, runs, runRange]);
  const runStatuses = buildRunStatusAnalytics(filteredRuns);
  const orderData = orders.map(order => {
    const product = products.find(item => item.id === order.productId);
    return product ? { productId: product.id, productName: product.name, category: product.category, units: order.qty } : null;
  }).filter((item): item is { productId: string; productName: string; category: string; units: number } => item !== null);
  const drilldownProducts = products.filter(product =>
    (!selectedCategory || product.category === selectedCategory) &&
    (!selectedStatus || stockStatus(product) === selectedStatus) &&
    (!selectedProductId || product.id === selectedProductId),
  );

  const handleCategoryBar = (entry: unknown) => {
    if (!entry || typeof entry !== "object") return;
    const item = entry as { category?: string; payload?: { category?: string } };
    const category = item.payload?.category ?? item.category;
    if (category) { setSelectedCategory(category); setSelectedProductId(null) };
  };

  const handleHealthSlice = (entry: unknown) => {
    if (!entry || typeof entry !== "object") return;
    const item = entry as { status?: string; payload?: { status?: string } };
    const status = item.payload?.status ?? item.status;
    if (status === "Healthy" || status === "Low stock" || status === "Out of stock") { setSelectedStatus(status); setSelectedProductId(null) };
  };

  return (
    <section className="space-y-5" aria-label="Operational insights">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Catalog products", inventory.totals.products],
          ["Units on hand", inventory.totals.units],
          ["Low-stock products", inventory.totals.lowStockProducts],
          ["Out of stock", inventory.totals.outOfStockProducts],
        ].map(([label, value]) => (
          <article key={label} className="rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4">
            <p className="text-xs text-[var(--rz-muted)]">{label}</p>
            <p className="mt-3 font-display text-3xl font-semibold text-[var(--rz-text)]">{value}</p>
          </article>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <article className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div><h3 className="text-base font-semibold text-[var(--rz-text)]">Inventory health</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Current stock status · threshold: 5 units</p></div>
            <span className="text-xs text-[var(--rz-muted)]">Select a segment to drill down</span>
          </div>
          <div className="h-64 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={inventory.health} dataKey="products" nameKey="status" innerRadius={58} outerRadius={88} paddingAngle={3} onClick={handleHealthSlice}>
                  {inventory.health.map((entry, index) => (
                    <Cell key={entry.status} fill={["var(--rz-chart-positive)", "var(--rz-chart-warning)", "var(--rz-chart-danger)"][index]} cursor="pointer" />
                  ))}
                </Pie>
                <Tooltip content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const point = payload[0].payload as { status: string; products: number };
                  return <div className="rounded-xl border border-[var(--rz-border)] bg-[var(--rz-chart-tooltip)] p-3 text-xs text-[var(--rz-text)] shadow-lg"><p className="font-semibold">{point.status}</p><p className="mt-1">{point.products} catalog products</p><p className="mt-1 text-[var(--rz-muted)]">Click to list matching products</p></div>;
                }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-[var(--rz-muted)]">
            {inventory.health.map((entry, index) => (
              <button key={entry.status} onClick={() => { setSelectedStatus(entry.status); setSelectedProductId(null) }} className="inline-flex min-h-9 items-center gap-2 rounded-lg px-1 hover:bg-[var(--rz-bg)]"><i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: ["var(--rz-chart-positive)", "var(--rz-chart-warning)", "var(--rz-chart-danger)"][index] }} />{entry.status}: {entry.products}</button>
            ))}
          </div>
        </article>

        <article className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div><h3 className="text-base font-semibold text-[var(--rz-text)]">Units by category</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Current catalog quantities · not a sales chart</p></div>
            <select aria-label="Filter analytics category" value={categoryFilter} onChange={event => { setCategoryFilter(event.target.value); setSelectedCategory(event.target.value === "All" ? null : event.target.value); setSelectedProductId(null) }} className="min-h-10 max-w-48 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-xs text-[var(--rz-text)]"><option value="All">All categories</option>{categoryOptions.map(category => <option key={category} value={category}>{category}</option>)}</select>
          </div>
          <div className="h-64 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={visibleCategories} margin={{ top: 8, right: 8, bottom: 34, left: 0 }}>
                <CartesianGrid stroke="var(--rz-chart-grid)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="category" angle={-24} textAnchor="end" interval={0} height={64} tick={{ fill: "var(--rz-chart-tick)", fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fill: "var(--rz-chart-tick)", fontSize: 11 }} />
                <Tooltip content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const point = payload[0].payload as { category: string; units: number; productCount: number; lowStockCount: number; outOfStockCount: number };
                  return <div className="rounded-xl border border-[var(--rz-border)] bg-[var(--rz-chart-tooltip)] p-3 text-xs text-[var(--rz-text)] shadow-lg"><p className="font-semibold">{point.category}</p><p className="mt-1">{point.units} units across {point.productCount} products</p><p className="mt-1">Low: {point.lowStockCount} · Out: {point.outOfStockCount}</p><p className="mt-1 text-[var(--rz-muted)]">Click bar to list category products</p></div>;
                }} />
                <Bar dataKey="units" name="Units on hand" fill="var(--rz-chart-accent)" radius={[5, 5, 0, 0]} onClick={handleCategoryBar} cursor="pointer" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
      </div>

      <article className="rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-base font-semibold text-[var(--rz-text)]">Workflow run status</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Counts from recorded workflow runs; not sales or performance metrics</p></div><select aria-label="Workflow history range" value={runRange} onChange={event => setRunRange(event.target.value as RunRange)} className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-xs text-[var(--rz-text)]"><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="all">All recorded runs</option></select></div>
        {runStatuses.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{runStatuses.map(item => <div key={item.status} className="rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-4"><p className="text-xs capitalize text-[var(--rz-muted)]">{item.status}</p><p className="mt-2 text-2xl font-semibold text-[var(--rz-text)]">{item.count}</p></div>)}</div> : <p className="rounded-xl border border-dashed border-[var(--rz-border)] p-6 text-sm text-[var(--rz-muted)]">No recorded workflow runs in this range.</p>}
      </article>

      <article className="rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5">
        <div className="mb-4"><h3 className="text-base font-semibold text-[var(--rz-text)]">Synthetic demo orders</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">{orderData.length} sample order records · no timestamps · not a sales trend or forecast</p></div>
        <div className="h-56 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={orderData} margin={{ top: 8, right: 8, bottom: 34, left: 0 }}><CartesianGrid stroke="var(--rz-chart-grid)" strokeDasharray="3 3" vertical={false}/><XAxis dataKey="productName" interval={0} angle={-20} textAnchor="end" height={58} tick={{ fill: "var(--rz-chart-tick)", fontSize: 10 }}/><YAxis allowDecimals={false} tick={{ fill: "var(--rz-chart-tick)", fontSize: 11 }}/><Tooltip content={({ active, payload }) => { if (!active || !payload?.length) return null; const point = payload[0].payload as { productName: string; category: string; units: number }; return <div className="rounded-xl border border-[var(--rz-border)] bg-[var(--rz-chart-tooltip)] p-3 text-xs text-[var(--rz-text)] shadow-lg"><p className="font-semibold">{point.productName}</p><p className="mt-1">{point.units} units in synthetic demo records</p><p className="mt-1 text-[var(--rz-muted)]">{point.category}</p></div> }}/><Bar dataKey="units" name="Synthetic units" fill="var(--rz-chart-accent)" radius={[5,5,0,0]} onClick={(entry: unknown) => { if (entry && typeof entry === "object") { const item = entry as { productId?: string; payload?: { productId?: string } }; const id = item.payload?.productId ?? item.productId; if (id) { setSelectedProductId(id); setSelectedCategory(null); setSelectedStatus(null) } } }}/></BarChart></ResponsiveContainer></div>
      </article>

      <article className="rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-base font-semibold text-[var(--rz-text)]">Drilldown · catalog records</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Select a chart segment or bar to filter this list.</p></div><div className="flex flex-wrap gap-2"><span className="rounded-full bg-[var(--rz-bg)] px-3 py-1.5 text-xs text-[var(--rz-muted)]">{selectedCategory ?? "All categories"}</span><span className="rounded-full bg-[var(--rz-bg)] px-3 py-1.5 text-xs text-[var(--rz-muted)]">{selectedStatus ?? "All stock statuses"}</span><span className="rounded-full bg-[var(--rz-bg)] px-3 py-1.5 text-xs text-[var(--rz-muted)]">{selectedProductId ? products.find(product => product.id === selectedProductId)?.name ?? selectedProductId : "All products"}</span><button onClick={() => { setSelectedCategory(null); setSelectedStatus(null); setSelectedProductId(null); setCategoryFilter("All") }} className="min-h-8 px-2 text-xs underline">Clear</button></div></div>
        {drilldownProducts.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{drilldownProducts.slice(0, 12).map(product => <div key={product.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-[var(--rz-border)] p-3"><Photo src={product.imageUrl} alt={product.name} className="h-14 w-14 shrink-0 rounded-lg" illustrative={false}/><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-[var(--rz-text)]">{product.name}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.category}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.stock} units · {stockStatus(product)}</p></div><span className="text-xs font-medium text-[var(--rz-text)]">{money(product.priceCents)}</span></div>)}</div> : <p className="rounded-xl border border-dashed border-[var(--rz-border)] p-6 text-sm text-[var(--rz-muted)]">No catalog products match this drilldown.</p>}
        {drilldownProducts.length > 12 && <p className="mt-3 text-xs text-[var(--rz-muted)]">Showing 12 of {drilldownProducts.length} matching catalog products.</p>}
      </article>

      <p className="text-xs text-[var(--rz-muted)]">{synthetic ? "Synthetic catalog snapshot" : "Connected catalog snapshot"}. Prior-period comparison is unavailable because the supplied data has no historical inventory snapshots or timestamped order series. No forecasts are inferred.</p>
    </section>
  );
}
