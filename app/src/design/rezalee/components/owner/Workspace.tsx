import { useEffect, useMemo, useState, type FormEvent } from "react"
import { usePersistedState } from "../../hooks/usePersistedState"
import AIHubPanel from "./AIHubPanel"
import RunDetail from "../ops/RunDetail"
import ErrorBoundary from "../shared/ErrorBoundary"
import type { MerchantProduct, Proposal, Rules, Run } from "../../types"
import { categories, money, checkProposal, bundle, creatorBundle } from "../../data/api"
import { Badge, Button, Card, Drawer, EmptyState, Input, Modal, Photo, Table, Wordmark } from "../shared/UI"
import Icon, { type IconName } from "../shared/Icon"

type WorkspaceTab = "Overview" | "Products" | "Approvals" | "Analytics" | "Rules" | "Settings" | "Catalog" | "Inventory" | "AI Hub" | "Insights"

type Props = {
  products: MerchantProduct[]
  runs: Run[]
  rules: Rules
  bundles: Proposal[]
  notice?: string
  operatorToken: string
  onOperatorTokenChange: (token: string) => void
  onRefreshRuns?: () => Promise<boolean>
  onApprove: (id: string, note: string) => void
  onReject: (id: string, note: string) => void
  onRetry: (id: string) => void
  onEditProposal: (id: string, proposal: Proposal) => void
  onSaveRules: (rules: Rules) => Promise<boolean> | boolean
  onSubmitRequest: (request: string) => Promise<void> | void
  onEditProduct: (id: string, priceCents: number, stock: number) => Promise<string | null>
  persisted?: boolean
  onExit: () => void
  darkTheme: boolean
  themeMode: "light" | "dark" | "system"
  onSetTheme: (mode: "light" | "dark" | "system") => void
}

const navigation: Array<[WorkspaceTab, IconName]> = [
  ["Overview", "grid"], ["Products", "search"], ["Approvals", "shield"],
  ["Analytics", "compare"], ["Rules", "menu"], ["Settings", "settings"],
]

function isWorkspaceTab(value: unknown): value is WorkspaceTab {
  return value === "Overview" || value === "Products" || value === "Approvals" || value === "Analytics" || value === "Rules" || value === "Settings" || value === "Catalog" || value === "Inventory" || value === "AI Hub" || value === "Insights"
}

function categoryMedian(products: MerchantProduct[], category: string): number {
  const values = products.filter(product => product.category === category).map(product => product.stock).sort((a, b) => a - b)
  if (!values.length) return 0
  const middle = Math.floor(values.length / 2)
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2
}

function isRelativeExcess(product: MerchantProduct, products: MerchantProduct[], threshold = 5): boolean {
  const median = categoryMedian(products, product.category)
  return product.stock > threshold && median > 0 && product.stock > median * 2
}



function stockLabel(product: MerchantProduct, products: MerchantProduct[], threshold = 5): string {
  if (product.stock <= 0) return "Out of stock"
  if (product.stock <= threshold) return "Low stock"
  if (isRelativeExcess(product, products, threshold)) return "Relative excess"
  return "Healthy"
}

export default function Workspace(props: Props) {
  const { products, runs, rules, bundles, notice, operatorToken, onOperatorTokenChange, onRefreshRuns, onSaveRules, onSubmitRequest, onExit, persisted, darkTheme, themeMode, onSetTheme } = props
  const [tab, setTab] = usePersistedState<WorkspaceTab>("workspace", "Overview", isWorkspaceTab)
  useEffect(() => { if (tab === "Catalog" || tab === "Inventory") setTab("Products"); else if (tab === "AI Hub" || tab === "Insights") setTab("Analytics") }, [tab, setTab])
  const [sellerLowStockThreshold, setSellerLowStockThreshold] = usePersistedState<number>("sellerLowStockThreshold", 5, (value): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 50)
  useEffect(() => {
    if ((tab === "Overview" || tab === "Approvals") && onRefreshRuns) void onRefreshRuns()
  }, [tab, onRefreshRuns])
  const [selectedId, setSelectedId] = useState<string>()
  const pending = runs.filter(run => run.status === "awaiting_approval")
  const selected = runs.find(run => run.id === selectedId) ?? pending[0] ?? runs[0]
  const [category, setCategory] = useState("All")
  const [query, setQuery] = useState("")
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out" | "healthy">("all")
  const [request, setRequest] = useState("")
  const [copilotBusy, setCopilotBusy] = useState(false)
  const [copilotError, setCopilotError] = useState("")
  const [draft, setDraft] = useState(rules)
  const [syncedRules, setSyncedRules] = useState(rules)
  if (syncedRules !== rules) { setSyncedRules(rules); setDraft(rules) }
  const [confirm, setConfirm] = useState(false)
  const [savingRules, setSavingRules] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [previewTemplate, setPreviewTemplate] = useState<"remote" | "creator">("remote")
  const [edit, setEdit] = useState<MerchantProduct | null>(null)
  const [editMode, setEditMode] = useState<"catalog" | "stock">("catalog")
  const [price, setPrice] = useState("")
  const [stock, setStock] = useState("")
  const [saving, setSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [whatIfDiscount, setWhatIfDiscount] = useState(0)
  const [tierMinItems, setTierMinItems] = useState("")
  const [tierMinCategories, setTierMinCategories] = useState("")
  const [tierDiscount, setTierDiscount] = useState("")

  const low = products.filter(product => product.stock > 0 && product.stock <= sellerLowStockThreshold)
  const outOfStock = products.filter(product => product.stock <= 0)
  const excess = products.filter(product => isRelativeExcess(product, products, sellerLowStockThreshold))
  const panel = "min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 md:p-6"
  const filtered = products.filter(product => (category === "All" || product.category === category) && `${product.name} ${product.brand} ${product.kind}`.toLowerCase().includes(query.toLowerCase()) && (stockFilter === "all" || (stockFilter === "out" && product.stock <= 0) || (stockFilter === "low" && product.stock > 0 && product.stock <= sellerLowStockThreshold) || (stockFilter === "healthy" && product.stock > sellerLowStockThreshold)))
  const invalidProduct = price === "" || stock === "" || !Number.isFinite(+price) || +price < 5 || +price > 2500 || !Number.isInteger(+stock) || +stock < 0 || +stock > 999
  const invalidTiers = (draft.bundleDiscountTiers ?? []).some(tier => !tier.id || !Number.isInteger(tier.minItemCount) || tier.minItemCount < 2 || tier.minItemCount > 20 || !Number.isInteger(tier.minCategoryCount) || tier.minCategoryCount < 1 || tier.minCategoryCount > tier.minItemCount || !Number.isFinite(tier.discountPct) || tier.discountPct < 0 || tier.discountPct > 90)
  const invalidRules = !Number.isFinite(draft.minMarginPct) || !Number.isFinite(draft.maxDiscountPct) || draft.minMarginPct < 0 || draft.minMarginPct > 95 || draft.maxDiscountPct < 0 || draft.maxDiscountPct > 90 || invalidTiers
  const previewProposal = previewTemplate === "creator" ? creatorBundle : bundle
  const currentPreviewChecks = checkProposal(previewProposal, rules, products)
  const proposedPreviewChecks = checkProposal(previewProposal, draft, products)
  const previewDiscountChecks = checkProposal({ ...previewProposal, discountPct: whatIfDiscount }, draft, products)
  const choose = (next: WorkspaceTab) => { setTab(next); window.scrollTo({ top: 0 }) }
  const openEdit = (product: MerchantProduct, mode: "catalog" | "stock") => {
    setEdit(product)
    setEditMode(mode)
    setEditError(null)
    setPrice((product.priceCents / 100).toString())
    setStock(product.stock.toString())
  }
  const submitCopilot = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const text = request.trim()
    if (!text || copilotBusy) return
    setCopilotBusy(true); setCopilotError("")
    try { await onSubmitRequest(text); setRequest(""); choose("Approvals") }
    catch (error) { setCopilotError(error instanceof Error ? error.message : "The workflow request could not be completed.") }
    finally { setCopilotBusy(false) }
  }
  const prepareOpportunity = async (proposal: Proposal) => {
    const requestText = proposal.id === "creator" ? "Prepare a creator kit for video recording" : "Create a remote-work bundle for a compact home office"
    setCopilotBusy(true); setCopilotError("")
    try { await onSubmitRequest(requestText); choose("Approvals") }
    catch (error) { setCopilotError(error instanceof Error ? error.message : "The workflow request could not be completed.") }
    finally { setCopilotBusy(false) }
  }
  const addBundleTier = () => {
    const minItemCount = Number(tierMinItems)
    const minCategoryCount = Number(tierMinCategories)
    const discountPct = Number(tierDiscount)
    if (!Number.isInteger(minItemCount) || minItemCount < 2 || minItemCount > 20 || !Number.isInteger(minCategoryCount) || minCategoryCount < 1 || minCategoryCount > minItemCount || !Number.isFinite(discountPct) || discountPct < 0 || discountPct > 90) return
    setSaved(false)
    setDraft(current => ({ ...current, bundleDiscountTiers: [...(current.bundleDiscountTiers ?? []), { id: `bundle-tier-${Date.now()}`, minItemCount, minCategoryCount, discountPct }] }))
    setTierMinItems("")
    setTierMinCategories("")
    setTierDiscount("")
  }
  const saveRules = async () => {
    if (invalidRules) return
    setSavingRules(true)
    setSaveError("")
    try {
      const success = await onSaveRules(draft)
      if (!success) {
        setSaveError("The rule change was not saved. Your active rules remain unchanged.")
        return
      }
      setSaved(true)
      setConfirm(false)
    } catch {
      setSaveError("The rule change could not be saved. Your active rules remain unchanged.")
    } finally {
      setSavingRules(false)
    }
  }
  const activity = useMemo(() => runs.flatMap(run => run.events.map((event, index) => ({
    ...event, id: `${run.id}-${index}`, runId: run.id,
  }))).sort((a, b) => b.at.localeCompare(a.at)), [runs])

  return <div data-theme={darkTheme ? "dark" : "light"} className="rz-workspace min-h-screen bg-[var(--rz-bg)] text-[var(--rz-text)] md:flex">
    <aside className="flex shrink-0 flex-col border-b border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 md:sticky md:top-0 md:h-screen md:w-60 md:border-b-0 md:border-r md:p-6">
      <button onClick={onExit} aria-label="Rezalee storefront" className="min-h-11 text-left"><Wordmark /></button>
      <div className="mb-6 mt-7 flex items-center gap-3 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-[var(--rz-orange)] text-sm text-white">R</span><div><p className="text-sm font-medium">Rezalee Store</p><p className="text-xs text-[var(--rz-muted)]">Merchant workspace</p></div></div>
      <p className="mb-3 text-xs uppercase tracking-[.15em] text-[var(--rz-muted)]">Commercial operations</p>
      <nav aria-label="Merchant" className="flex gap-1 overflow-x-auto md:flex-col">{navigation.map(([name, icon]) => <button key={name} onClick={() => choose(name)} aria-current={tab === name ? "page" : undefined} className={`flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-left text-sm ${tab === name ? "bg-[var(--rz-green)] font-medium text-[var(--rz-bg)]" : "text-[var(--rz-muted)] hover:bg-[var(--rz-bg)]"}`}><Icon name={icon} size={18} />{name}</button>)}</nav>
      <div className="mt-auto pt-7"><a href="/orders" className="flex min-h-11 items-center gap-2 text-sm text-[var(--rz-muted)]">Orders ↗</a><button onClick={onExit} className="flex min-h-11 items-center gap-2 text-sm text-[var(--rz-muted)]">↗ View customer store</button><div className="mt-4 border-t border-[var(--rz-border)] pt-4"><p className="text-sm">Store owner <span className="ml-2 text-xs text-[var(--rz-muted)]">Store owner</span></p><p className="mt-2 text-xs text-[var(--rz-muted)]">{persisted ? "Connected to database" : "Local session · catalog API unavailable"}</p></div></div>
    </aside>

    <main className="min-w-0 flex-1">
      <header className="flex min-h-20 flex-wrap items-center justify-between gap-3 border-b border-[var(--rz-border)] px-5 md:px-9"><p className="text-sm text-[var(--rz-muted)]">Workspace <span className="px-3">/</span><span className="text-[var(--rz-text)]">{tab}</span></p><div className="flex items-center gap-3"><label className="sr-only" htmlFor="seller-theme">Color theme</label><select id="seller-theme" aria-label="Color theme" value={themeMode} onChange={event => onSetTheme(event.target.value as "light" | "dark" | "system")} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-xs"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></div></header>
      <div className="mx-auto max-w-[1500px] p-5 md:p-9">
        {notice && <p role="alert" className="mb-5 rounded-xl border border-[var(--rz-danger)] bg-[var(--rz-danger-soft)] p-3 text-sm text-[var(--rz-danger)]">{notice}</p>}
        <div className="mb-7 flex flex-wrap items-start justify-between gap-4"><div><p className="mb-2 text-xs uppercase tracking-[.15em] text-[var(--rz-orange)]">Intelligence. With oversight.</p><h1 className="font-display text-3xl font-medium tracking-tight md:text-4xl">{tab === "Overview" ? "Your business, in focus." : tab}</h1><p className="mt-3 max-w-2xl text-sm text-[var(--rz-muted)]">{tab === "Overview" ? "A shared view of your catalog, inventory, and decisions that need you." : tab === "Products" ? "One workspace for catalog content, stock levels, filters and quick adjustments." : tab === "Analytics" ? "Order-backed analytics, operational signals and recommendations that remain subject to seller rules and human approval." : "Connected to the same catalog customers explore. Actions remain reviewable and policy-checked."}</p></div>{tab === "Overview" && <Button onClick={() => document.getElementById("overview-copilot")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Open operations copilot <Icon name="arrow" size={16} /></Button>}</div>

        {tab === "Overview" && <>
          <section className="mb-6 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-6"><div className="flex items-start gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--rz-orange)] text-white"><Icon name="spark" /></span><div><h2 className="text-lg font-medium">Your next best action is ready.</h2><p className="mt-2 max-w-xl text-sm leading-6 text-[var(--rz-muted)]">Stored proposals are available in the approval centre. {low.length + outOfStock.length} products need stock attention. Catalog changes and workflow decisions are checked against the current server state.</p></div></div><button onClick={() => choose("Approvals")} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Review proposals →</button></section>

          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[["Catalog products", products.length, `${new Set(products.map(product => product.category)).size} technology groups`], ["Low / out of stock", low.length + outOfStock.length, "Current stock snapshot"], ["Awaiting approval", pending.length, `${bundles.length - 1} published bundle(s)`], ["Catalog source", persisted ? "API" : "Local", persisted ? "Connected product endpoint" : "Local fallback data"]].map(([label, value, note]) => <article className={panel} key={label}><p className="text-sm text-[var(--rz-muted)]">{label}</p><strong className="my-4 block font-display text-4xl font-medium">{value}</strong><p className="text-xs text-[var(--rz-muted)]">{note}</p></article>)}</div>

          <div className="mb-6 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
            <section className={`${panel} flex flex-col justify-between`}><div><h2 className="text-lg">Approval centre</h2><p className="mt-2 text-sm leading-6 text-[var(--rz-muted)]">All stored proposals, edits and decisions are managed in one database-backed queue. Every approval re-checks current stock and seller rules.</p></div><button onClick={() => choose("Approvals")} className="mt-5 min-h-11 w-fit rounded-xl bg-[var(--rz-orange-action)] px-4 text-sm font-semibold text-[var(--rz-bg)]">Open approval centre →</button></section>
            <section className={panel}><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg">Inventory attention</h2><button onClick={() => choose("Products")} className="min-h-11 text-xs text-[var(--rz-orange)]">Manage ↗</button></div>{[...outOfStock, ...low, ...excess.filter(product => !low.includes(product) && !outOfStock.includes(product))].slice(0, 5).map(product => <div key={product.id} className="flex items-center gap-3 border-t border-[var(--rz-border)] py-3"><Photo src={product.imageUrl} alt={product.name} className="h-12 w-12 rounded-lg" illustrative={false}/><div className="min-w-0 flex-1"><p className="truncate text-sm">{product.name}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.category}</p></div><span className="text-right text-xs text-[var(--rz-muted)]">{product.stock} units<br/>{stockLabel(product, products, sellerLowStockThreshold)}</span></div>)}<p className="mt-3 text-xs leading-5 text-[var(--rz-muted)]">Low-stock threshold: {sellerLowStockThreshold} units. Relative excess is compared with the category median, not a demand forecast.</p></section>
          </div>

          <section id="overview-copilot" className={`${panel} mb-6 scroll-mt-6`}><div className="mb-4 flex items-center gap-3 text-[var(--rz-orange)]"><Icon name="spark" /><span className="text-xs uppercase tracking-widest">Operations copilot · live workflow API</span></div><h2 className="mb-3 text-xl">What should we prepare?</h2><form onSubmit={submitCopilot}><textarea aria-label="Operations request" value={request} onChange={event => setRequest(event.target.value)} placeholder="Create a remote-work bundle, or prepare a creator kit…" className="min-h-24 w-full rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-4 text-sm"/><div className="mt-4 flex flex-wrap items-center justify-between gap-4"><span className="text-xs text-[var(--rz-muted)]">AI proposes · server policy validates · you approve</span><Button disabled={!request.trim() || copilotBusy}>{copilotBusy ? "Preparing workflow…" : "Submit to workflow →"}</Button></div></form>{copilotError && <p role="alert" className="mt-3 rounded-lg bg-[var(--rz-danger-soft)] p-3 text-sm text-[var(--rz-danger)]">{copilotError}</p>}<p className="mt-3 text-xs leading-5 text-[var(--rz-muted)]">Requests run through the existing workflow API. The resulting proposal is stored for human review.</p></section>

          <section className={`${panel} mb-6`}><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg">Quick-start workflows</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">Suggestions use recorded complementary relationships, not co-purchase claims.</p></div></div><div className="grid gap-4 lg:grid-cols-2">{[bundle, creatorBundle].map(proposal => { const checks = checkProposal(proposal, rules, products); const ready = checks.every(check => check.passed); return <article key={proposal.id} className="rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-4"><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-purple)]">Quick-start request</p><h3 className="mt-2 text-lg font-semibold">{proposal.name}</h3><p className="mt-2 text-sm leading-6 text-[var(--rz-muted)]">{proposal.explanation}</p><div className="my-4 flex gap-2">{proposal.items.map(item => { const product = products.find(candidate => candidate.id === item.productId); return product ? <Photo key={item.productId} src={product.imageUrl} alt={product.name} className="h-16 w-16 rounded-lg" illustrative={false}/> : null })}</div><p className="mb-3 text-xs text-[var(--rz-muted)]">{ready ? "Current policy checks pass." : "Policy review required."} {checks.filter(check => !check.passed).map(check => check.rule).join(" · ")}</p><Button disabled={copilotBusy} onClick={() => void prepareOpportunity(proposal)}>{copilotBusy ? "Preparing…" : "Ask AI to prepare →"}</Button></article>})}</div></section>

          <div className="mb-6 grid gap-6 lg:grid-cols-2"><section className={panel}><h2 className="text-lg">Demand signals</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">Persisted demand-event analytics are not connected yet.</p><p className="mt-4 text-sm text-[var(--rz-muted)]">No server-backed demand events endpoint is available. No counts are inferred from browser-only interactions.</p></section><section className={panel}><h2 className="text-lg">Recent recorded activity</h2>{activity.slice(0, 5).length ? activity.slice(0, 5).map(event => <div key={event.id} className="block min-h-12 w-full border-t border-[var(--rz-border)] py-3 text-left"><span className="block text-xs text-[var(--rz-muted)]">{event.runId} · {new Date(event.at).toLocaleString()}</span><span className="mt-1 block text-sm">{event.step}</span></div>) : <p className="mt-4 text-sm text-[var(--rz-muted)]">No recorded activity yet.</p>}</section></div>

          <section className={panel}><h2 className="text-lg">What-if discount simulator</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">Preview only. Uses the existing policy engine and does not change prices or publish a bundle.</p><div className="mt-4 grid gap-4 md:grid-cols-[1fr_2fr]"><label className="text-sm">Example scenario<select value={previewTemplate} onChange={event => setPreviewTemplate(event.target.value as "remote" | "creator")} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"><option value="remote">Remote-work essentials</option><option value="creator">Creator starter kit</option></select></label><label className="text-sm">Discount preview: {whatIfDiscount}%<input type="range" min="0" max={rules.maxDiscountPct} value={whatIfDiscount} onChange={event => setWhatIfDiscount(Number(event.target.value))} className="mt-3 w-full accent-[var(--rz-orange)]"/></label></div><div className="mt-4 grid gap-2 sm:grid-cols-2">{previewDiscountChecks.map(check => <div key={check.rule} className="rounded-lg border border-[var(--rz-border)] p-3"><p className={`text-sm font-semibold ${check.passed ? "text-[var(--rz-success)]" : "text-[var(--rz-danger)]"}`}>{check.passed ? "PASS" : "BLOCKED"} · {check.rule}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{check.detail}</p></div>)}</div></section>
        </>}

        {tab === "Products" && <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">Products & stock</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">One catalog view for customer-facing details, stock status and seller economics.</p></div><div className="flex flex-wrap gap-2"><Input aria-label="Search products" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name, brand or type" className="min-w-0"/><select aria-label="Product category" value={category} onChange={event => setCategory(event.target.value)} className="min-h-11 max-w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"><option value="All">All categories</option>{categories.map(item => <option key={item}>{item}</option>)}</select><select aria-label="Stock status filter" value={stockFilter} onChange={event => setStockFilter(event.target.value as "all" | "low" | "out" | "healthy")} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"><option value="all">All stock</option><option value="low">Low stock</option><option value="out">Out of stock</option><option value="healthy">Healthy stock</option></select></div></div>
          <div className="grid gap-3 sm:grid-cols-3"><article className={panel}><p className="text-xs text-[var(--rz-muted)]">Low stock · ≤ {sellerLowStockThreshold} units</p><p className="mt-2 font-display text-3xl">{low.length}</p></article><article className={panel}><p className="text-xs text-[var(--rz-muted)]">Out of stock</p><p className="mt-2 font-display text-3xl">{outOfStock.length}</p></article><article className={panel}><p className="text-xs text-[var(--rz-muted)]">Relative excess · &gt; 2× category median</p><p className="mt-2 font-display text-3xl">{excess.length}</p></article></div>
          <div className="overflow-hidden rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)]"><Table className="min-w-[980px] text-left text-sm"><thead><tr className="border-b border-[var(--rz-border)] text-xs text-[var(--rz-muted)]">{["Product", "Category", "Price", "Gross margin", "On hand", "Stock status", "Actions"].map(label => <th key={label} className="px-4 py-4 font-medium">{label}</th>)}</tr></thead><tbody>{filtered.map(product => { const margin = product.priceCents > 0 && product.costCents > 0 ? (product.priceCents - product.costCents) / product.priceCents * 100 : null; const status = product.stock <= 0 ? "Out of stock" : product.stock <= sellerLowStockThreshold ? "Low stock" : "Healthy"; return <tr key={product.id} className="border-b border-[var(--rz-border)] last:border-0"><td className="px-4 py-3"><div className="flex items-center gap-3"><Photo src={product.imageUrl} alt={product.name} className="h-12 w-12 rounded-lg"/><div><p className="font-medium">{product.name}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.brand} · {product.kind}</p></div></div></td><td className="px-4 py-3 text-[var(--rz-muted)]">{product.category}</td><td className="px-4 py-3 font-medium tabular-nums">{money(product.priceCents)}</td><td className="px-4 py-3 tabular-nums">{margin === null ? "—" : `${margin.toFixed(1)}%`}</td><td className="px-4 py-3 font-semibold tabular-nums">{product.stock}</td><td className="px-4 py-3"><Badge tone={product.stock <= sellerLowStockThreshold ? "warning" : "brand"}>{status}</Badge></td><td className="px-4 py-3"><div className="flex gap-2"><button onClick={() => openEdit(product, "catalog")} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Edit</button><button onClick={() => openEdit(product, "stock")} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Adjust stock</button></div></td></tr>})}</tbody></Table>{!filtered.length && <div className="p-4"><EmptyState title="No matching products" description="Try another search, category or stock filter." action={<button onClick={() => { setQuery(""); setCategory("All"); setStockFilter("all") }} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Clear filters</button>}/></div>}</div>
          <p className="text-xs leading-5 text-[var(--rz-muted)]">Gross margin is calculated from stored integer-cent price and cost values. Reserved units and days of cover are not present in the current data contract; no estimates are shown.</p>
        </section>}

        {tab === "Approvals" && <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Human approval queue</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">Approvals re-check the latest policy and current catalog stock.</p></div><div className="flex flex-wrap items-end gap-2"><label className="text-xs text-[var(--rz-muted)]">Operator token (if required)<input type="password" autoComplete="off" defaultValue={operatorToken} onBlur={event => onOperatorTokenChange(event.target.value.trim())} className="mt-1 block min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm" /></label><button onClick={() => void onRefreshRuns?.()} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Refresh</button><span className="rounded-full bg-[var(--rz-green)] px-3 py-2 text-xs text-[var(--rz-bg)]">{pending.length} awaiting review</span></div></div>
          <div className="flex flex-wrap gap-2">{runs.map(run => <button key={run.id} aria-pressed={run.id === selected?.id} onClick={() => setSelectedId(run.id)} className={`min-h-11 max-w-[260px] truncate rounded-xl border px-3 text-xs ${run.id === selected?.id ? "border-[var(--rz-orange)] font-semibold" : "border-[var(--rz-border)] text-[var(--rz-muted)]"}`}>{run.request}</button>)}</div>
          {selected ? <RunDetail key={selected.id + selected.status} run={selected} products={products} checks={selected.status === "awaiting_approval" || selected.status === "rejected_by_policy" ? checkProposal(selected.proposal, rules, products) : selected.checks} onApprove={props.onApprove} onReject={props.onReject} onRetry={props.onRetry} onEditProposal={props.onEditProposal} /> : <EmptyState title="Nothing to review" description="Ask the operations copilot to prepare a bundle." />}
        </section>}

        {tab === "Analytics" && <ErrorBoundary label="Analytics"><AIHubPanel operatorToken={operatorToken} onOperatorTokenChange={onOperatorTokenChange} showApprovalQueue={false} /></ErrorBoundary>}

        {tab === "Settings" && <section className="grid gap-5 lg:grid-cols-2"><Card className="p-5 md:p-6"><h2 className="text-lg font-semibold">Workspace preferences</h2><p className="mt-2 text-sm text-[var(--rz-muted)]">Configure local seller workspace behavior. Theme is shared with the customer storefront.</p><label className="mt-6 block text-sm font-medium">Low-stock threshold <span className="ml-2 text-xs text-[var(--rz-muted)]">{sellerLowStockThreshold} units</span><input aria-label="Low stock threshold" type="range" min="1" max="50" value={sellerLowStockThreshold} onChange={event => setSellerLowStockThreshold(Number(event.target.value))} className="mt-3 w-full accent-[var(--rz-orange-action)]"/></label><p className="mt-2 text-xs text-[var(--rz-muted)]">Used for stock attention labels in this workspace. This preference does not change server inventory rules.</p></Card><Card className="p-5 md:p-6"><h2 className="text-lg font-semibold">AI provider status</h2><p className="mt-2 text-sm text-[var(--rz-muted)]">Provider credentials remain server-side and are never displayed here.</p><div className="mt-5 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-4"><p className="text-sm font-medium">Connection status</p><p className="mt-1 text-xs text-[var(--rz-muted)]">Not independently verified in this workspace view. Use the AI service health endpoint and server logs for operational status.</p></div><p className="mt-4 text-xs text-[var(--rz-muted)]">Seller access and authorization are governed by the server, not by this local preference panel.</p></Card></section>}
        {tab === "Rules" && <section className="space-y-6"><div className="grid gap-6 xl:grid-cols-[.8fr_1.2fr]"><section className={panel}><h2 className="text-xl font-semibold">Commercial guardrails</h2><p className="mt-2 text-sm leading-6 text-[var(--rz-muted)]">These rules apply to all new bundle proposals across the catalog. Approvals always revalidate the active rules.</p><div className="mt-6 space-y-5"><label className="block text-sm">Minimum margin · 0–95%<input type="number" min="0" max="95" step="0.5" aria-label="Minimum margin percent" value={Number.isNaN(draft.minMarginPct) ? "" : draft.minMarginPct} onChange={event => { setSaved(false); setDraft(current => ({ ...current, minMarginPct: event.target.value === "" ? NaN : Number(event.target.value) })) }} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"/></label><label className="block text-sm">Maximum discount · 0–90%<input type="number" min="0" max="90" step="0.5" aria-label="Maximum discount percent" value={Number.isNaN(draft.maxDiscountPct) ? "" : draft.maxDiscountPct} onChange={event => { setSaved(false); setDraft(current => ({ ...current, maxDiscountPct: event.target.value === "" ? NaN : Number(event.target.value) })) }} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"/></label></div><div className="mt-6 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Bundle discount tiers · seller-configured</h3><p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">A tier matches distinct product count and category mix. The server caps it by maximum discount and rejects it if minimum margin fails. No tiers means no bundle discount.</p><div className="mt-3 space-y-2">{(draft.bundleDiscountTiers ?? []).map((tier, index) => <div key={tier.id} className="grid gap-2 rounded-xl border border-[var(--rz-border)] p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"><p className="text-xs text-[var(--rz-muted)] sm:col-span-4">{tier.id}</p><p className="text-xs">{tier.minItemCount}+ products</p><p className="text-xs">{tier.minCategoryCount}+ categories</p><p className="text-xs">{tier.discountPct}% requested discount</p><button aria-label={`Remove bundle discount tier ${index + 1}`} onClick={() => { setSaved(false); setDraft(current => ({ ...current, bundleDiscountTiers: (current.bundleDiscountTiers ?? []).filter(item => item.id !== tier.id) })) }} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-2 text-xs">Remove</button></div>)}</div><div className="mt-3 grid gap-2 sm:grid-cols-4"><label className="text-xs">Min. products<input aria-label="Tier minimum product count" type="number" min="2" max="20" value={tierMinItems} onChange={event => setTierMinItems(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2"/></label><label className="text-xs">Min. categories<input aria-label="Tier minimum category count" type="number" min="1" max="20" value={tierMinCategories} onChange={event => setTierMinCategories(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2"/></label><label className="text-xs">Discount %<input aria-label="Tier discount percentage" type="number" min="0" max="90" step="0.5" value={tierDiscount} onChange={event => setTierDiscount(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2"/></label><button onClick={addBundleTier} disabled={(draft.bundleDiscountTiers ?? []).length >= 20 || !tierMinItems || !tierMinCategories || !tierDiscount || !Number.isInteger(Number(tierMinItems)) || Number(tierMinItems) < 2 || Number(tierMinItems) > 20 || !Number.isInteger(Number(tierMinCategories)) || Number(tierMinCategories) < 1 || Number(tierMinCategories) > Number(tierMinItems) || !Number.isFinite(Number(tierDiscount)) || Number(tierDiscount) < 0 || Number(tierDiscount) > 90} className="mt-4 min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Add tier</button></div></div>{invalidRules && <p role="alert" className="mt-4 text-sm text-[var(--rz-danger)]">Check margin, maximum discount and each seller tier. Tier product count must be at least 2 and category count cannot exceed product count.</p>}<p className="mt-5 rounded-xl bg-[var(--rz-bg)] p-3 text-xs text-[var(--rz-muted)]">Scope: all new bundle proposals and all subsequent approval decisions. Existing published bundles are not retroactively withdrawn.</p><Button disabled={invalidRules || JSON.stringify(draft) === JSON.stringify(rules)} onClick={() => { setSaveError(""); setConfirm(true) }} className="mt-6">Review rule changes →</Button>{saved && <p role="status" className="mt-4 text-sm text-[var(--rz-success)]">Rules saved {persisted ? "to the connected database" : "in this browser session"}.</p>}{saveError && <p role="alert" className="mt-4 text-sm text-[var(--rz-danger)]">{saveError}</p>}</section>

          <section className={panel}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">What would this change block?</h2><p className="mt-2 text-sm text-[var(--rz-muted)]">Preview uses the existing `checkProposal` policy engine; no duplicate rule logic.</p></div><select aria-label="Select a proposal to preview" value={previewTemplate} onChange={event => setPreviewTemplate(event.target.value as "remote" | "creator")} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"><option value="remote">Remote-work bundle</option><option value="creator">Creator starter kit</option></select></div><div className="mt-5 space-y-3">{proposedPreviewChecks.map(check => { const before = currentPreviewChecks.find(item => item.rule === check.rule); const changedToBlocked = Boolean(before?.passed && !check.passed); return <div key={check.rule} className="rounded-xl border border-[var(--rz-border)] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{check.rule === "Margin" ? "Commercial margin" : check.rule}</p><span className={`text-xs font-semibold ${check.passed ? "text-[var(--rz-success)]" : "text-[var(--rz-danger)]"}`}>{check.passed ? "PASS" : "BLOCKED"}</span></div><p className="mt-1 text-xs text-[var(--rz-muted)]">Current: {before?.passed ? "Pass" : "Blocked"} · Proposed: {check.passed ? "Pass" : "Blocked"}</p>{changedToBlocked && <p className="mt-1 text-xs font-medium text-[var(--rz-danger)]">This rule change would block the selected proposal.</p>}<p className="mt-1 text-xs text-[var(--rz-muted)]">{check.rule === "Margin" ? (check.passed ? "Commercial margin guardrail passes." : "Commercial margin guardrail would block publication.") : check.detail}</p></div>})}</div><div className="mt-6 border-t border-[var(--rz-border)] pt-5"><label className="block text-sm">Discount scenario: {whatIfDiscount}%<input type="range" min="0" max="90" value={whatIfDiscount} onChange={event => setWhatIfDiscount(Number(event.target.value))} className="mt-3 w-full accent-[var(--rz-orange)]"/></label><div className="mt-3 flex flex-wrap gap-2">{previewDiscountChecks.map(check => <span key={check.rule} className={`rounded-full px-3 py-2 text-xs ${check.passed ? "bg-[var(--rz-green-soft)] text-[var(--rz-success)]" : "bg-[var(--rz-danger-soft)] text-[var(--rz-danger)]"}`}>{check.rule}: {check.passed ? "Pass" : "Blocked"}</span>)}</div></div></section></div></section>}
      </div>
    </main>

    {confirm && <Modal title="Confirm commercial rule changes" onClose={() => !savingRules && setConfirm(false)}><p className="my-5 text-sm">Minimum margin: {rules.minMarginPct}% → {draft.minMarginPct}%<br/>Maximum discount: {rules.maxDiscountPct}% → {draft.maxDiscountPct}%<br/>Bundle discount tiers: {rules.bundleDiscountTiers?.length ?? 0} → {draft.bundleDiscountTiers?.length ?? 0}</p><p className="mb-6 text-sm text-[var(--rz-muted)]">Scope: all new bundle proposals. Every approval will re-check the latest saved policy.</p>{saveError && <p role="alert" className="mb-4 text-sm text-[var(--rz-danger)]">{saveError}</p>}<div className="flex flex-wrap gap-3"><button disabled={savingRules} onClick={() => setConfirm(false)} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Cancel</button><Button disabled={savingRules || invalidRules} onClick={() => void saveRules()}>{savingRules ? "Saving…" : "Confirm & save rules"}</Button></div></Modal>}

    {edit && <Drawer title={editMode === "stock" ? `Quick stock adjustment · ${edit.name}` : `Edit catalog record · ${edit.name}`} onClose={() => !saving && setEdit(null)}><p className="mb-5 text-sm text-[var(--rz-muted)]">{editMode === "stock" ? "Adjust on-hand stock only. Reserved units and days cover are not available in the supplied data." : "Price and stock edits update the shared merchant and customer catalog."}</p><div className="space-y-4">{editMode === "catalog" && <label className="flex items-center justify-between gap-4 text-sm">Retail price · USD<input aria-label="Retail price" type="number" min="5" max="2500" step=".01" value={price} onChange={event => setPrice(event.target.value)} className="min-h-11 w-32 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"/></label>}<label className="flex items-center justify-between gap-4 text-sm">On-hand stock · units<input aria-label="Stock units" type="number" min="0" max="999" value={stock} onChange={event => setStock(event.target.value)} className="min-h-11 w-32 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"/></label></div>{invalidProduct && <p className="mt-4 text-sm text-[var(--rz-danger)]">{editMode === "stock" ? "Stock must be a whole number from 0–999." : "Price must be $5–$2,500; stock must be a whole number from 0–999."}</p>}{editError && <p role="alert" className="mt-4 text-sm text-[var(--rz-danger)]">{editError}</p>}<Button disabled={invalidProduct || saving} className="mt-6" onClick={async () => { setSaving(true); setEditError(null); const nextPrice = editMode === "stock" ? edit.priceCents : Math.round(+price * 100); const error = await props.onEditProduct(edit.id, nextPrice, +stock); setSaving(false); if (error) setEditError(error); else setEdit(null) }}>{saving ? "Saving…" : editMode === "stock" ? "Save stock adjustment" : "Save catalog changes"}</Button></Drawer>}
  </div>
}
