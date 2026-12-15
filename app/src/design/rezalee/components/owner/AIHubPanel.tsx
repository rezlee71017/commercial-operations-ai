"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { AiHubData } from "@/db/ai-hub";
import { Button, Tabs } from "../shared/UI";

type Period = 7 | 30 | 90;
type View = "Overview" | "Sales" | "Inventory" | "Bundles" | "Demand" | "Recommendations";
type Snapshot = { period: Period; status: "ready"; data: AiHubData } | { period: Period; status: "error"; message: string };
type EditItem = { productId: string; qty: number };

const money = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(cents / 100);
const pct = (value: number | null) => value === null ? "—" : `${value.toFixed(1)}%`;
const delta = (value: number | null) => value === null ? "No prior-period baseline" : `${value > 0 ? "+" : ""}${value.toFixed(1)}% vs previous period`;
const marginDelta = (value: number | null) => value === null ? "No prior-period baseline" : `${value > 0 ? "+" : ""}${value.toFixed(1)} pp vs previous period`;

function EmptyState({ children }: { children: string }) {
  return <div className="grid min-h-40 place-items-center rounded-xl border border-dashed border-[var(--rz-border)] px-4 text-center text-sm text-[var(--rz-muted)]">{children}</div>;
}

function ChartPanel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return <section className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 md:p-5">
    <div className="mb-4"><h3 className="text-base font-semibold">{title}</h3>{note && <p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">{note}</p>}</div>
    {children}
  </section>;
}

function Skeleton() {
  return <div aria-label="Loading AI Hub data" role="status" className="space-y-5 animate-pulse">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[1, 2, 3, 4].map(key => <div key={key} className="h-28 rounded-2xl bg-[var(--rz-border)]/60" />)}</div>
    <div className="grid gap-5 lg:grid-cols-2"><div className="h-72 rounded-2xl bg-[var(--rz-border)]/60"/><div className="h-72 rounded-2xl bg-[var(--rz-border)]/60"/></div>
  </div>;
}

export default function AIHubPanel({ operatorToken, onOperatorTokenChange: setOperatorToken, showApprovalQueue = true }: { operatorToken: string; onOperatorTokenChange: (token: string) => void; showApprovalQueue?: boolean }) {
  const [period, setPeriod] = useState<Period>(30);
  const [view, setView] = useState<View>("Overview")
  const viewOptions: readonly View[] = ["Overview", "Sales", "Inventory", "Bundles", "Demand"];
  const [tokenDraft, setTokenDraft] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [busyRunId, setBusyRunId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [editRunId, setEditRunId] = useState("");
  const [editItems, setEditItems] = useState<EditItem[]>([]);
  const [editDiscount, setEditDiscount] = useState("0");
  const [editExplanation, setEditExplanation] = useState("");
  const [whatIfDiscount, setWhatIfDiscount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    fetch(`/api/operator/ai-hub?period=${period}`, { headers: { Accept: "application/json", ...(operatorToken ? { Authorization: `Bearer ${operatorToken}` } : {}) }, signal: controller.signal })
      .then(async response => {
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const message = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : `AI Hub request failed (${response.status})`;
          throw new Error(message);
        }
        return body as AiHubData;
      })
      .then(data => { if (active) setSnapshot({ period, status: "ready", data }); })
      .catch(error => { if (active && !controller.signal.aborted) setSnapshot({ period, status: "error", message: error instanceof Error ? error.message : "Could not load AI Hub data." }); });
    return () => { active = false; controller.abort(); };
  }, [period, reloadTick, operatorToken]);

  const current = snapshot?.period === period ? snapshot : null;
  const loading = current === null;
  const data = current?.status === "ready" ? current.data : null;
  const error = current?.status === "error" ? current.message : "";
  const hasVerifiedOrderData = Boolean(data && data.dataQuality.currentPeriodOrderCount > 0 && data.dataQuality.syntheticOrderCount === 0 && data.dataQuality.demoCustomerOrderCount === 0);
  const hasVerifiedCatalogData = Boolean(data && data.dataQuality.catalogProductCount > 0 && data.dataQuality.syntheticCatalogProductCount === 0);
  const hasVerifiedCommercialData = hasVerifiedOrderData && hasVerifiedCatalogData;
  const filteredCategories = useMemo(() => data?.revenueByCategory.filter(item => categoryFilter === "All" || item.category === categoryFilter) ?? [], [data, categoryFilter]);
  const abcSummary = useMemo(() => {
    if (!data) return [];
    return ["A", "B", "C"].map(group => ({ name: group, count: data.abcClassification.filter(item => item.class === group).length }));
  }, [data]);
  const whatIf = useMemo(() => {
    if (!data) return null;
    const discount = Math.min(whatIfDiscount, data.rules.maxDiscountPct);
    const values = data.catalogEconomics.filter(item => item.priceCents > 0);
    const beforeRevenue = values.reduce((sum, item) => sum + item.priceCents, 0);
    const cost = values.reduce((sum, item) => sum + item.costCents, 0);
    const afterRevenue = values.reduce((sum, item) => sum + Math.round(item.priceCents * (100 - discount) / 100), 0);
    const passing = values.filter(item => {
      const discountedPrice = Math.round(item.priceCents * (100 - discount) / 100);
      return discountedPrice > 0 && ((discountedPrice - item.costCents) / discountedPrice) * 100 >= data.rules.minMarginPct;
    }).length;
    return {
      beforeMarginPct: beforeRevenue > 0 ? (beforeRevenue - cost) / beforeRevenue * 100 : null,
      afterMarginPct: afterRevenue > 0 ? (afterRevenue - cost) / afterRevenue * 100 : null,
      passing,
      total: values.length,
    };
  }, [data, whatIfDiscount]);

  const runAction = async (runId: string, decision: "approve" | "reject") => {
    if (busyRunId) return;
    setBusyRunId(runId);
    setActionError("");
    setActionNotice("");
    try {
      const response = await fetch(`/api/runs/${encodeURIComponent(runId)}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", ...(operatorToken ? { Authorization: `Bearer ${operatorToken}` } : {}) },
        body: JSON.stringify({ decision, note: "Reviewed in seller AI Hub." }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = typeof body === "object" && body !== null && "message" in body && typeof body.message === "string" ? body.message : `Decision failed (${response.status})`;
        throw new Error(message);
      }
      setActionNotice(decision === "approve" ? `Proposal ${runId} approved and executed through the existing policy path.` : `Proposal ${runId} rejected and recorded.`);
      setReloadTick(value => value + 1);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not save this decision.");
    } finally {
      setBusyRunId(null);
    }
  };

  const startEdit = (run: NonNullable<typeof data>["recommendationQueue"][number]) => {
    setEditRunId(run.id);
    setEditItems(run.proposal.items.map(item => ({ ...item })));
    setEditDiscount(String(run.proposal.discountPct));
    setEditExplanation(run.proposal.explanation ?? "");
    setActionError("");
  };

  const saveEdit = async () => {
    if (!data || !editRunId || busyRunId) return;
    const discountPct = Number(editDiscount);
    if (!Number.isFinite(discountPct) || discountPct < 0 || discountPct > data.rules.maxDiscountPct || !editItems.length || editItems.some(item => !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 99)) {
      setActionError(`Enter valid item quantities and a discount from 0 to ${data.rules.maxDiscountPct}%.`);
      return;
    }
    setBusyRunId(editRunId);
    setActionError("");
    try {
      const existing = data.recommendationQueue.find(run => run.id === editRunId);
      const response = await fetch(`/api/runs/${encodeURIComponent(editRunId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Accept: "application/json", ...(operatorToken ? { Authorization: `Bearer ${operatorToken}` } : {}) },
        body: JSON.stringify({ proposal: {
          items: editItems,
          discountPct,
          explanation: editExplanation,
          ...(existing?.proposal.budgetCents !== undefined ? { budgetCents: existing.proposal.budgetCents } : {}),
        } }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = typeof body === "object" && body !== null && "message" in body && typeof body.message === "string" ? body.message : `Proposal edit failed (${response.status})`;
        throw new Error(message);
      }
      setEditRunId("");
      setActionNotice(`Proposal ${editRunId} updated and revalidated. It still requires human approval.`);
      setReloadTick(value => value + 1);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not save the proposal edit.");
    } finally {
      setBusyRunId(null);
    }
  };

  const panelClass = "min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 md:p-5";
  const chartEmpty = !data || data.current.orderCount === 0;

  if (loading) return <Skeleton />;
  if (error || !data) return <section role="alert" className={panelClass}><h2 className="text-lg font-semibold">AI Hub data unavailable</h2><p className="mt-2 text-sm text-[var(--rz-muted)]">{error || "No response from the seller analytics endpoint."}</p><div className="mt-4 flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1 text-xs text-[var(--rz-muted)]">Operator token (held in memory only)<input aria-label="Operator token" type="password" autoComplete="off" value={tokenDraft} onChange={event => setTokenDraft(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"/></label><Button onClick={() => { setOperatorToken(tokenDraft.trim()); setReloadTick(value => value + 1); }}>Connect / Retry</Button></div></section>;

  return <section className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-[.15em] text-[var(--rz-orange)]">Seller intelligence · evidence first</p><p className="mt-1 text-sm text-[var(--rz-muted)]">Operational insights derived from recorded orders, catalog economics, inventory and audit events.</p></div>
      <div className="flex flex-wrap items-center gap-2"><label className="sr-only" htmlFor="ai-hub-period">Reporting period</label><select id="ai-hub-period" value={period} onChange={event => setPeriod(Number(event.target.value) as Period)} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select><button onClick={() => setReloadTick(value => value + 1)} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-sm">Refresh</button></div>
    </div>

    <div className="flex flex-wrap items-end gap-2 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-3">
      <label className="min-w-0 flex-1 text-xs text-[var(--rz-muted)]">Operator token (optional in local development; held in memory only)<input aria-label="Operator token" type="password" autoComplete="off" value={tokenDraft} onChange={event => setTokenDraft(event.target.value)} placeholder="Enter OPERATOR_TOKEN when required" className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"/></label>
      <button onClick={() => { setOperatorToken(tokenDraft.trim()); setReloadTick(value => value + 1); }} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Connect</button>
      {operatorToken && <button onClick={() => { setOperatorToken(""); setTokenDraft(""); }} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Disconnect</button>}
    </div>

    <Tabs<View> value={view} options={viewOptions} onChange={setView} />
    <div className="flex flex-wrap gap-2 text-xs">{data.dataQuality.orderHistoryCapped && <span className="rounded-full bg-[var(--rz-warning-soft)] px-3 py-2 text-[var(--rz-warning)]">Order history capped at latest 5,000 records</span>}{data.dataQuality.workflowRunsCapped && <span className="rounded-full bg-[var(--rz-warning-soft)] px-3 py-2 text-[var(--rz-warning)]">Workflow list capped at latest 100 records</span>}{data.dataQuality.auditHistoryCapped && <span className="rounded-full bg-[var(--rz-warning-soft)] px-3 py-2 text-[var(--rz-warning)]">Audit feed capped at latest 40 events</span>}</div>

    {actionNotice && <p role="status" className="rounded-xl border border-[var(--rz-border)] bg-[var(--rz-green-soft)] p-3 text-sm text-[var(--rz-success)]">{actionNotice}</p>}
    {actionError && <p role="alert" className="rounded-xl border border-red-300 bg-[var(--rz-danger-soft)] p-3 text-sm text-[var(--rz-danger)]">{actionError}</p>}

    {view === "Overview" && <>
      {hasVerifiedCommercialData ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Revenue", money(data.current.revenueCents), delta(data.deltas.revenuePct)],
          ["Orders", data.current.orderCount.toLocaleString(), delta(data.deltas.ordersPct)],
          ["Gross margin", pct(data.current.marginPct), marginDelta(data.deltas.marginPoints)],
          ["Average order", money(data.current.averageOrderCents), delta(data.deltas.averageOrderPct)],
        ].map(([label, value, note]) => <article key={label} className={panelClass}><p className="text-xs text-[var(--rz-muted)]">{label}</p><p className="my-3 font-display text-3xl font-semibold tabular-nums">{value}</p><p className="text-xs text-[var(--rz-muted)]">{note}</p></article>)}
      </div> : <EmptyState title="Verified commercial analytics are not available" description="Revenue, order and margin KPIs are withheld until live order records and a live catalog are connected."/>}
      <div className="grid gap-5">
        <ChartPanel title="Sales trend" note={`Revenue by recorded order date · ${period}-day view`}>
          {!hasVerifiedOrderData || chartEmpty ? <EmptyState>Verified order history is not available in this period.</EmptyState> : <ResponsiveContainer width="100%" height={260}><AreaChart data={data.salesTrend}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="date" tick={{ fontSize: 10 }}/><YAxis tick={{ fontSize: 10 }} tickFormatter={value => money(Number(value))}/><Tooltip formatter={value => money(Number(value ?? 0))}/><Area type="monotone" dataKey="revenueCents" name="Revenue" stroke="var(--rz-chart-1)" fill="var(--rz-chart-1)" fillOpacity={0.14}/></AreaChart></ResponsiveContainer>}
        </ChartPanel>
        
      </div>
      <div className="grid gap-5">
        <ChartPanel title="Estimated next 7 days" note={data.forecast?.method ?? "No recent order activity is available to calculate this estimate."}>
          {hasVerifiedOrderData && data.forecast ? <div className="flex h-[240px] flex-col justify-center"><p className="text-xs text-[var(--rz-muted)]">Estimated revenue</p><p className="mt-3 font-display text-4xl font-semibold tabular-nums">{money(data.forecast.nextSevenDaysRevenueCents)}</p><span className="mt-4 inline-flex w-fit rounded-full bg-[var(--rz-warning-soft)] px-3 py-2 text-xs text-[var(--rz-warning)]">ESTIMATED · NOT A PREDICTIVE MODEL</span></div> : <EmptyState>Not enough recent order history for an estimate.</EmptyState>}
        </ChartPanel>
      </div>
      
      
      <ChartPanel title="AI activity feed" note="Append-only audit events from the existing database.">
        {data.activity.length === 0 ? <EmptyState>No audit events have been recorded.</EmptyState> : <div className="max-h-[360px] space-y-3 overflow-y-auto">{data.activity.slice(0, 12).map(entry => <article key={entry.id} className="border-b border-[var(--rz-border)] pb-3 last:border-0"><p className="text-xs text-[var(--rz-muted)]">{new Date(entry.at).toLocaleString()} · {entry.actor}</p><p className="mt-1 text-sm font-medium">{entry.action.replaceAll(".", " ")}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{entry.entityType}: {entry.entityId}</p></article>)}</div>}
      </ChartPanel>
    </>}

    {view === "Sales" && <div className="grid gap-5 xl:grid-cols-2">
      <ChartPanel title="Sales trend" note={`Recorded daily revenue · ${period}-day period`}>
        {!hasVerifiedOrderData || chartEmpty ? <EmptyState>Verified sales history is not available in this period.</EmptyState> : <ResponsiveContainer width="100%" height={300}><AreaChart data={data.salesTrend}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="date" tick={{ fontSize: 10 }}/><YAxis tick={{ fontSize: 10 }} tickFormatter={value => money(Number(value))}/><Tooltip formatter={value => money(Number(value ?? 0))}/><Area type="monotone" dataKey="revenueCents" name="Revenue" stroke="var(--rz-chart-1)" fill="var(--rz-chart-1)" fillOpacity={0.15}/></AreaChart></ResponsiveContainer>}
      </ChartPanel>
      <ChartPanel title="Revenue and margin by category">
        <div className="mb-3"><label className="sr-only" htmlFor="category-filter-sales">Filter categories</label><select id="category-filter-sales" value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)} className="min-h-9 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2 text-xs"><option value="All">All categories</option>{data.revenueByCategory.map(item => <option key={item.category}>{item.category}</option>)}</select></div>
        {!hasVerifiedCommercialData ? <EmptyState>Category revenue and margin require verified orders and live catalog economics.</EmptyState> : filteredCategories.length === 0 ? <EmptyState>No category sales are available.</EmptyState> : <ResponsiveContainer width="100%" height={300}><BarChart data={filteredCategories}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="category" tick={{ fontSize: 10 }}/><YAxis tick={{ fontSize: 10 }} tickFormatter={value => money(Number(value))}/><Tooltip formatter={value => money(Number(value ?? 0))}/><Legend/><Bar dataKey="revenueCents" name="Revenue" fill="var(--rz-chart-1)"/><Bar dataKey="marginCents" name="Margin" fill="var(--rz-chart-4)"/></BarChart></ResponsiveContainer>}
      </ChartPanel>
      <ChartPanel title="Top products by margin">{!hasVerifiedCommercialData ? <EmptyState>Verified sales and live catalog economics are required for this view.</EmptyState> : <ResponsiveContainer width="100%" height={280}><BarChart data={data.topProducts} layout="vertical"><XAxis type="number" tickFormatter={value => `${value}%`}/><YAxis type="category" dataKey="name" width={130}/><Tooltip formatter={value => pct(Number(value))}/><Bar dataKey="marginPct" name="Margin" fill="var(--rz-chart-1)"/></BarChart></ResponsiveContainer>}</ChartPanel>
      <ChartPanel title="Bottom products by margin">{!hasVerifiedCommercialData ? <EmptyState>Verified sales and live catalog economics are required for this view.</EmptyState> : <ResponsiveContainer width="100%" height={280}><BarChart data={data.bottomProducts} layout="vertical"><XAxis type="number" tickFormatter={value => `${value}%`}/><YAxis type="category" dataKey="name" width={130}/><Tooltip formatter={value => pct(Number(value))}/><Bar dataKey="marginPct" name="Margin" fill="var(--rz-chart-4)"/></BarChart></ResponsiveContainer>}</ChartPanel>
    </div>}

    {view === "Sales" && <div className="mt-5 grid gap-5 xl:grid-cols-2">
      <ChartPanel title="Bundle performance" note="Counts only orders with more than one distinct product. Pair counts are co-occurrence, not causal uplift.">
        {!hasVerifiedOrderData ? <EmptyState>Verified multi-product orders are not available for bundle performance.</EmptyState> : data.bundlePerformance.orderCount === 0 ? <EmptyState>No multi-product orders recorded in this period.</EmptyState> : <div className="grid gap-4 sm:grid-cols-2"><div><p className="text-xs text-[var(--rz-muted)]">Multi-product orders</p><p className="mt-2 font-display text-3xl">{data.bundlePerformance.orderCount}</p></div><div><p className="text-xs text-[var(--rz-muted)]">Revenue from multi-product orders</p><p className="mt-2 font-display text-3xl">{money(data.bundlePerformance.revenueCents)}</p></div></div>}
      </ChartPanel>
      <ChartPanel title="Rule what-if simulator" note="Catalog unit economics only: one unit per SKU, no assumed sales-volume change or demand uplift.">
        {!hasVerifiedCatalogData ? <EmptyState>Live catalog economics are required for a commercial what-if calculation.</EmptyState> : <div className="grid gap-5 md:grid-cols-[1fr_1.2fr]"><label className="block text-sm">Scenario discount: {Math.min(whatIfDiscount, data.rules.maxDiscountPct)}%<input aria-label="What-if discount percentage" type="range" min="0" max={data.rules.maxDiscountPct} value={Math.min(whatIfDiscount, data.rules.maxDiscountPct)} onChange={event => setWhatIfDiscount(Number(event.target.value))} className="mt-3 w-full accent-[var(--rz-orange)]"/><p className="mt-2 text-xs text-[var(--rz-muted)]">Seller maximum: {data.rules.maxDiscountPct}% · Minimum margin: {data.rules.minMarginPct}%</p></label><div className="grid grid-cols-2 gap-3"><div className="rounded-xl bg-[var(--rz-bg)] p-3"><p className="text-xs text-[var(--rz-muted)]">Margin before</p><p className="mt-2 text-2xl font-semibold">{pct(whatIf?.beforeMarginPct ?? null)}</p></div><div className="rounded-xl bg-[var(--rz-bg)] p-3"><p className="text-xs text-[var(--rz-muted)]">Margin after</p><p className="mt-2 text-2xl font-semibold">{pct(whatIf?.afterMarginPct ?? null)}</p></div><p className="col-span-2 text-xs text-[var(--rz-muted)]">{whatIf?.passing ?? 0} / {whatIf?.total ?? 0} catalog SKUs pass the minimum-margin rule at this discount. This is a deterministic scenario check, not an approved rule change.</p></div></div>}
      </ChartPanel>
    </div>}

    {view === "Inventory" && <div className="space-y-5">
      <ChartPanel title="Inventory health" note="Days of cover = current on-hand stock ÷ average daily units sold in the selected period. No sales means not derivable. Low-stock threshold is the existing 5-unit rule; relative overstock is >2× category median.">
        {!hasVerifiedCatalogData ? <EmptyState>Live inventory records are not available. Non-live stock counts are withheld from operational analytics.</EmptyState> : data.inventoryHealth.length === 0 ? <EmptyState>No catalog inventory records.</EmptyState> : <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b border-[var(--rz-border)] text-xs text-[var(--rz-muted)]">{["Product", "On hand", "Units sold", "Days cover", "Risk"].map(label => <th key={label} className="px-2 py-3 font-medium">{label}</th>)}</tr></thead><tbody>{data.inventoryHealth.map(item => <tr key={item.productId} className="border-b border-[var(--rz-border)] last:border-0"><td className="px-2 py-3"><p className="font-medium">{item.name}</p><p className="text-xs text-[var(--rz-muted)]">{item.category}</p></td><td className="px-2 py-3 tabular-nums">{item.stock}</td><td className="px-2 py-3 tabular-nums">{item.unitsSold}</td><td className="px-2 py-3 tabular-nums">{item.daysCover === null ? "Not derivable" : `${item.daysCover} days`}</td><td className="px-2 py-3"><span className="rounded-full bg-[var(--rz-bg)] px-2 py-1 text-xs">{item.risk.replaceAll("_", " ")}</span></td></tr>)}</tbody></table></div>}
      </ChartPanel>
      <div className="grid gap-5 lg:grid-cols-2">
        <ChartPanel title="ABC classification" note="A: first 80% cumulative revenue; B: next 15%; C: remaining products. Based on recorded sales only.">
          {!hasVerifiedCommercialData || abcSummary.every(item => item.count === 0) ? <EmptyState>Verified sales and live catalog economics are required for ABC classification.</EmptyState> : <ResponsiveContainer width="100%" height={260}><PieChart><Pie data={abcSummary} dataKey="count" nameKey="name" outerRadius={90} label>{abcSummary.map(item => <Cell key={item.name} fill={item.name === "A" ? "var(--rz-chart-1)" : item.name === "B" ? "var(--rz-chart-4)" : "var(--rz-chart-6)"}/>)}</Pie><Tooltip/><Legend/></PieChart></ResponsiveContainer>}
        </ChartPanel>
        
      </div>
    </div>}

    {view === "Bundles" && (!hasVerifiedOrderData ? <EmptyState>Verified multi-item order data is not available. Bundle performance is withheld until live orders are recorded.</EmptyState> : <div className="space-y-5"><div className="grid gap-3 sm:grid-cols-2"><article className={panelClass}><p className="text-xs text-[var(--rz-muted)]">Multi-item orders</p><p className="my-3 font-display text-3xl">{data.bundlePerformance.orderCount.toLocaleString()}</p><p className="text-xs text-[var(--rz-muted)]">Recorded orders containing multiple products</p></article><article className={panelClass}><p className="text-xs text-[var(--rz-muted)]">Top recorded pairs</p><p className="my-3 font-display text-3xl">{data.bundlePerformance.topPairs.length}</p><p className="text-xs text-[var(--rz-muted)]">Co-occurrence, not causal evidence</p></article></div><ChartPanel title="Bundle and product-pair performance" note="Pairs are calculated from stored order lines. Co-occurrence does not prove a recommendation caused a purchase.">{data.bundlePerformance.topPairs.length ? <div className="space-y-3">{data.bundlePerformance.topPairs.map((pair, index) => <div key={`${pair.name}-${index}`} className="flex items-center justify-between gap-4 border-b border-[var(--rz-border)] pb-3 last:border-0"><p className="text-sm">{pair.name}</p><strong className="tabular-nums">{pair.orders.toLocaleString()} orders</strong></div>)}</div> : <EmptyState>No multi-item order pairs are available in this period.</EmptyState>}</ChartPanel></div>)}
    {view === "Demand" && <ChartPanel title="Demand signals" note="Search and no-match event analytics require a persisted demand-events endpoint."><EmptyState>No server-backed demand-event table or endpoint is available. Search and chat activity are not treated as durable demand metrics.</EmptyState></ChartPanel>}
    {view === "Recommendations" && <div className="grid gap-5 xl:grid-cols-2">
      {showApprovalQueue && <ChartPanel title="Recommendation queue" note="Stored workflow proposals. AI proposes; server rules validate; a human decides.">
        {data.recommendationQueue.length === 0 ? <EmptyState>No proposals are awaiting human review.</EmptyState> : <div className="space-y-4">{data.recommendationQueue.map(run => <article key={run.id} className="rounded-xl border border-[var(--rz-border)] p-4"><p className="text-xs text-[var(--rz-muted)]">{run.id} · {new Date(run.createdAt).toLocaleString()}</p><h3 className="mt-2 font-semibold">{run.request}</h3><p className="mt-2 text-xs text-[var(--rz-muted)]">{run.proposal.items.map(item => `${item.productId} × ${item.qty}`).join(" · ")} · discount {run.proposal.discountPct}%</p>{run.evaluation && <p className="mt-2 text-xs text-[var(--rz-muted)]">Evaluated margin: {pct(run.evaluation.marginPct)} · total: {money(run.evaluation.totalCents)}</p>}<div className="mt-3 flex flex-wrap gap-2"><button disabled={busyRunId !== null} onClick={() => void runAction(run.id, "approve")} className="min-h-9 rounded-lg bg-[var(--rz-green)] px-3 text-xs text-[var(--rz-bg)] disabled:opacity-40">Approve & execute</button><button disabled={busyRunId !== null} onClick={() => void runAction(run.id, "reject")} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Reject</button><button disabled={busyRunId !== null} onClick={() => startEdit(run)} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Edit</button></div></article>)}</div>}
      </ChartPanel>}
      <ChartPanel title="AI activity feed" note="Audit history; decision actions are recorded before this feed refreshes.">
        {data.activity.length === 0 ? <EmptyState>No audit events recorded.</EmptyState> : <div className="max-h-[620px] space-y-3 overflow-y-auto">{data.activity.map(entry => <article key={entry.id} className="border-b border-[var(--rz-border)] pb-3 last:border-0"><p className="text-xs text-[var(--rz-muted)]">{new Date(entry.at).toLocaleString()} · {entry.actor}</p><p className="mt-1 text-sm font-medium">{entry.action}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{entry.entityType}: {entry.entityId}</p></article>)}</div>}
      </ChartPanel>
    </div>}

    {editRunId && <section className="rounded-2xl border border-[var(--rz-orange)]/50 bg-[var(--rz-surface)] p-5" aria-labelledby="edit-proposal-title"><div className="flex flex-wrap items-center justify-between gap-3"><h2 id="edit-proposal-title" className="text-lg font-semibold">Edit proposal · {editRunId}</h2><button onClick={() => setEditRunId("")} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Close editor</button></div><p className="mt-1 text-xs text-[var(--rz-muted)]">Every edit is revalidated against live catalog, stock and seller rules. Saving does not execute the proposal.</p><div className="mt-4 space-y-3">{editItems.map((item, index) => <div key={`${editRunId}-${index}`} className="grid gap-2 sm:grid-cols-[1fr_110px_auto]"><label className="sr-only" htmlFor={`edit-product-${index}`}>Product {index + 1}</label><select id={`edit-product-${index}`} value={item.productId} onChange={event => setEditItems(current => current.map((line, lineIndex) => lineIndex === index ? { ...line, productId: event.target.value } : line))} className="min-h-10 min-w-0 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2 text-xs">{data.catalogEconomics.map(product => <option key={product.productId} value={product.productId}>{product.name}</option>)}</select><label className="sr-only" htmlFor={`edit-qty-${index}`}>Quantity {index + 1}</label><input id={`edit-qty-${index}`} type="number" min="1" max="99" value={item.qty} onChange={event => setEditItems(current => current.map((line, lineIndex) => lineIndex === index ? { ...line, qty: Number(event.target.value) } : line))} className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2 text-xs"/><button onClick={() => setEditItems(current => current.filter((_, lineIndex) => lineIndex !== index))} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Remove</button></div>)}</div><div className="mt-3 flex flex-wrap gap-2"><button disabled={editItems.length >= 20 || data.catalogEconomics.length === 0} onClick={() => setEditItems(current => [...current, { productId: data.catalogEconomics[0].productId, qty: 1 }])} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Add product line</button><label className="flex items-center gap-2 text-xs">Discount %<input type="number" min="0" max={data.rules.maxDiscountPct} value={editDiscount} onChange={event => setEditDiscount(event.target.value)} className="min-h-10 w-24 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2"/></label></div><label className="mt-3 block text-xs">Proposal explanation<textarea value={editExplanation} onChange={event => setEditExplanation(event.target.value)} rows={2} className="mt-2 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3 text-sm"/></label><div className="mt-4 flex flex-wrap gap-2"><Button disabled={busyRunId !== null || !editItems.length} onClick={() => void saveEdit()}>{busyRunId === editRunId ? "Saving…" : "Save & revalidate"}</Button><button onClick={() => setEditRunId("")} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Cancel</button></div></section>}

    <p className="text-xs leading-5 text-[var(--rz-muted)]">Data source: database orders, order items, catalog, workflow runs and audit log. Counts reflect stored records and their source flags. No customer segmentation, returns, supplier, logistics, fraud or payment analytics are inferred because those records are not in the current data model.</p>
  </section>;
}
