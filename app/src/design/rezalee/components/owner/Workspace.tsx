import { useEffect, useMemo, useState, type FormEvent } from "react"
import { usePersistedState } from "../../hooks/usePersistedState"
import AnalyticsPanel from "./AnalyticsPanel"
import AIHubPanel from "./AIHubPanel"
import ErrorBoundary from "../shared/ErrorBoundary"
import type { MerchantProduct, Proposal, Rules, Run } from "../../types"
import { categories, money, checkProposal, bundle, creatorBundle } from "../../data/api"
import { Badge, Button, Modal, Photo, Wordmark } from "../shared/UI"
import Icon, { type IconName } from "../shared/Icon"
import RunDetail from "../ops/RunDetail"
import { getTrackedEvents } from "../../data/events"

type WorkspaceTab = "Overview" | "Catalog" | "Inventory" | "AI Hub" | "Approvals" | "Rules" | "Insights"

type Props = {
  products: MerchantProduct[]
  runs: Run[]
  rules: Rules
  bundles: Proposal[]
  onSaveRules: (rules: Rules) => Promise<boolean> | boolean
  onSubmitRequest: (request: string) => Promise<void> | void
  onApprove: (id: string, note: string) => void
  onReject: (id: string, note: string) => void
  onRetry: (id: string) => void
  onEditProposal: (id: string, proposal: Proposal) => void
  onEditProduct: (id: string, priceCents: number, stock: number) => Promise<string | null>
  persisted?: boolean
  notice?: string
  onRefreshRuns?: () => Promise<boolean>
  operatorToken: string
  onOperatorTokenChange: (token: string) => void
  onExit: () => void
  darkTheme: boolean
  onToggleTheme: () => void
}

const navigation: Array<[WorkspaceTab, IconName]> = [
  ["Overview", "grid"], ["Catalog", "search"], ["Inventory", "inventory"],
  ["AI Hub", "spark"], ["Approvals", "shield"], ["Rules", "menu"], ["Insights", "compare"],
]

function isWorkspaceTab(value: unknown): value is WorkspaceTab {
  return value === "Overview" || value === "Catalog" || value === "Inventory" || value === "AI Hub" || value === "Approvals" || value === "Rules" || value === "Insights"
}

function categoryMedian(products: MerchantProduct[], category: string): number {
  const values = products.filter(product => product.category === category).map(product => product.stock).sort((a, b) => a - b)
  if (!values.length) return 0
  const middle = Math.floor(values.length / 2)
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2
}

function isRelativeExcess(product: MerchantProduct, products: MerchantProduct[]): boolean {
  const median = categoryMedian(products, product.category)
  return product.stock > 5 && median > 0 && product.stock > median * 2
}

function contentCompleteness(product: MerchantProduct): { complete: number; total: number } {
  const checks = [
    Boolean(product.name.trim()), Boolean(product.brand.trim()), Boolean(product.category.trim()),
    Boolean(product.imageUrl), Object.keys(product.specs).length > 0,
    product.strengths.length > 0, Boolean(product.limitation.trim()),
  ]
  return { complete: checks.filter(Boolean).length, total: checks.length }
}

function stockLabel(product: MerchantProduct, products: MerchantProduct[]): string {
  if (product.stock <= 0) return "Out of stock"
  if (product.stock <= 5) return "Low stock"
  if (isRelativeExcess(product, products)) return "Relative excess"
  return "Healthy"
}

export default function Workspace(props: Props) {
  const { products, runs, rules, bundles, onSaveRules, onSubmitRequest, onExit, persisted, notice, onRefreshRuns, operatorToken, onOperatorTokenChange, darkTheme, onToggleTheme } = props
  const [tab, setTab] = usePersistedState<WorkspaceTab>("workspace", "Overview", isWorkspaceTab)
  const [category, setCategory] = useState("All")
  const [query, setQuery] = useState("")
  const [request, setRequest] = useState("")
  const [copilotError, setCopilotError] = useState("")
  const [draft, setDraft] = useState(rules)
  const [syncedRules, setSyncedRules] = useState(rules)
  if (syncedRules !== rules) { setSyncedRules(rules); setDraft(rules) }
  const [confirm, setConfirm] = useState(false)
  const [savingRules, setSavingRules] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [previewTemplate, setPreviewTemplate] = useState<"remote" | "creator">("remote")
  const [selectedId, setSelectedId] = useState(runs[0]?.id)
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

  useEffect(() => {
    if ((tab === "Overview" || tab === "Approvals") && onRefreshRuns) void onRefreshRuns()
  }, [tab, onRefreshRuns])

  const pending = runs.filter(run => run.status === "awaiting_approval")
  const low = products.filter(product => product.stock > 0 && product.stock <= 5)
  const outOfStock = products.filter(product => product.stock <= 0)
  const excess = products.filter(product => isRelativeExcess(product, products))
  const selected = runs.find(run => run.id === selectedId) ?? runs[0]
  const panel = "min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 md:p-6"
  const filtered = products.filter(product => (category === "All" || product.category === category) && `${product.name} ${product.brand} ${product.kind}`.toLowerCase().includes(query.toLowerCase()))
  const invalidProduct = price === "" || stock === "" || !Number.isFinite(+price) || +price < 5 || +price > 2500 || !Number.isInteger(+stock) || +stock < 0 || +stock > 999
  const invalidTiers = (draft.bundleDiscountTiers ?? []).some(tier => !tier.id || !Number.isInteger(tier.minItemCount) || tier.minItemCount < 2 || tier.minItemCount > 20 || !Number.isInteger(tier.minCategoryCount) || tier.minCategoryCount < 1 || tier.minCategoryCount > tier.minItemCount || !Number.isFinite(tier.discountPct) || tier.discountPct < 0 || tier.discountPct > 90)
  const invalidRules = !Number.isFinite(draft.minMarginPct) || !Number.isFinite(draft.maxDiscountPct) || draft.minMarginPct < 0 || draft.minMarginPct > 95 || draft.maxDiscountPct < 0 || draft.maxDiscountPct > 90 || invalidTiers
  const previewProposal = previewTemplate === "creator" ? creatorBundle : bundle
  const currentPreviewChecks = checkProposal(previewProposal, rules, products)
  const proposedPreviewChecks = checkProposal(previewProposal, draft, products)
  const previewDiscountChecks = checkProposal({ ...previewProposal, discountPct: whatIfDiscount }, draft, products)
  const choose = (next: WorkspaceTab) => { setTab(next); window.scrollTo({ top: 0 }) }
  const openRun = (run: Run) => { setSelectedId(run.id); choose("Approvals") }
  const openEdit = (product: MerchantProduct, mode: "catalog" | "stock") => {
    setEdit(product)
    setEditMode(mode)
    setEditError(null)
    setPrice((product.priceCents / 100).toString())
    setStock(product.stock.toString())
  }
  const submitCopilot = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!request.trim()) return
    setCopilotError("")
    try {
      await onSubmitRequest(request.trim())
      setRequest("")
      choose("Approvals")
    } catch (error) {
      setCopilotError(error instanceof Error ? error.message : "The operations request could not be completed.")
    }
  }
  const prepareOpportunity = async (proposal: Proposal) => {
    const requestText = proposal.id === "creator" ? "Prepare a creator kit" : "Create a remote-work bundle"
    setCopilotError("")
    try {
      await onSubmitRequest(requestText)
      choose("Approvals")
    } catch (error) {
      setCopilotError(error instanceof Error ? error.message : "The operations request could not be completed.")
    }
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
      <div className="mb-6 mt-7 flex items-center gap-3 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-[var(--rz-orange)] text-sm text-white">R</span><div><p className="text-sm font-medium">Rezalee Store</p><p className="text-xs text-[var(--rz-muted)]">Demo workspace</p></div></div>
      <p className="mb-3 text-xs uppercase tracking-[.15em] text-[var(--rz-muted)]">Commercial operations</p>
      <nav aria-label="Merchant" className="flex gap-1 overflow-x-auto md:flex-col">{navigation.map(([name, icon]) => <button key={name} onClick={() => choose(name)} aria-current={tab === name ? "page" : undefined} className={`flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-left text-sm ${tab === name ? "bg-[var(--rz-green)] font-medium text-white" : "text-[var(--rz-muted)] hover:bg-[var(--rz-bg)]"}`}><Icon name={icon} size={18} />{name}{name === "Approvals" && <span className="ml-auto rounded bg-white/15 px-2 text-xs">{pending.length}</span>}</button>)}</nav>
      <div className="mt-auto pt-7"><a href="/orders" className="flex min-h-11 items-center gap-2 text-sm text-[var(--rz-muted)]">Orders ↗</a><button onClick={onExit} className="flex min-h-11 items-center gap-2 text-sm text-[var(--rz-muted)]">↗ View customer store</button><div className="mt-4 border-t border-[var(--rz-border)] pt-4"><p className="text-sm">Alex Morgan <span className="ml-2 text-xs text-[var(--rz-muted)]">Demo owner</span></p><p className="mt-2 text-xs text-[var(--rz-muted)]">{persisted ? "Connected to database" : "In-memory prototype · Not connected"}</p></div></div>
    </aside>

    <main className="min-w-0 flex-1">
      <header className="flex min-h-20 flex-wrap items-center justify-between gap-3 border-b border-[var(--rz-border)] px-5 md:px-9"><p className="text-sm text-[var(--rz-muted)]">Workspace <span className="px-3">/</span><span className="text-[var(--rz-text)]">{tab}</span></p><div className="flex items-center gap-3"><button type="button" onClick={onToggleTheme} aria-pressed={darkTheme} aria-label={darkTheme ? "Switch to light mode" : "Switch to dark mode"} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-xs">{darkTheme ? "☀ Light" : "☾ Dark"}</button><Badge /></div></header>
      <div className="mx-auto max-w-[1500px] p-5 md:p-9">
        {notice && <p role="alert" className="mb-5 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">{notice}</p>}
        <div className="mb-7 flex flex-wrap items-start justify-between gap-4"><div><p className="mb-2 text-xs uppercase tracking-[.15em] text-[var(--rz-orange)]">Intelligence. With oversight.</p><h1 className="font-display text-3xl font-medium tracking-tight md:text-4xl">{tab === "Overview" ? "Your business, in focus." : tab}</h1><p className="mt-3 max-w-2xl text-sm text-[var(--rz-muted)]">{tab === "Overview" ? "A shared view of your catalog, inventory, and decisions that need you." : tab === "Catalog" ? "Merchandising and customer-facing product content. Edit what shoppers see." : tab === "Inventory" ? "On-hand stock and stock adjustments. Demand-derived cover and sales velocity are in AI Hub." : tab === "AI Hub" ? "Order-backed analytics, operational signals and recommendations that remain subject to seller rules and human approval." : "Connected to the same catalog customers explore. Actions remain reviewable and policy-checked."}</p></div>{tab === "Overview" && <Button onClick={() => document.getElementById("overview-copilot")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Open operations copilot <Icon name="arrow" size={16} /></Button>}</div>

        {tab === "Overview" && <>
          <section className="mb-6 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-6"><div className="flex items-start gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--rz-orange)] text-white"><Icon name="spark" /></span><div><h2 className="text-lg font-medium">Your next best action is ready.</h2><p className="mt-2 max-w-xl text-sm leading-6 text-[var(--rz-muted)]">{pending.length} proposal(s) awaiting review. {low.length + outOfStock.length} products need stock attention. Every action is grounded in the current catalog and recorded workflow state.</p></div></div><button onClick={() => choose("Approvals")} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Review proposals →</button></section>

          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[["Catalog products", products.length, `${new Set(products.map(product => product.category)).size} technology groups`], ["Low / out of stock", low.length + outOfStock.length, "Current stock snapshot"], ["Awaiting approval", pending.length, "Human decision required"], ["Published bundles", bundles.length, "Visible in customer Bundle Studio"]].map(([label, value, note]) => <article className={panel} key={label}><p className="text-sm text-[var(--rz-muted)]">{label}</p><strong className="my-4 block font-display text-4xl font-medium">{value}</strong><p className="text-xs text-[var(--rz-muted)]">{note}</p></article>)}</div>

          <div className="mb-6 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
            <section className={panel}><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg">Decision queue</h2><button onClick={() => choose("Approvals")} className="min-h-11 text-xs text-[var(--rz-orange)]">View all ↗</button></div>{runs.slice(0, 4).map(run => <button key={run.id} onClick={() => openRun(run)} className="flex min-h-20 w-full flex-wrap items-center justify-between gap-3 border-t border-[var(--rz-border)] py-4 text-left"><span><span className="block text-xs text-[var(--rz-muted)]">{run.id}</span><span className="mt-1 block text-sm">{run.request}</span></span><span className={`rounded-full px-3 py-2 text-xs ${run.status === "awaiting_approval" ? "bg-[var(--rz-green)] text-white" : "bg-[var(--rz-bg)] text-[var(--rz-muted)]"}`}>{run.status.replace(/_/g, " ")}</span></button>)}</section>
            <section className={panel}><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg">Inventory attention</h2><button onClick={() => choose("Inventory")} className="min-h-11 text-xs text-[var(--rz-orange)]">Manage ↗</button></div>{[...outOfStock, ...low, ...excess.filter(product => !low.includes(product) && !outOfStock.includes(product))].slice(0, 5).map(product => <div key={product.id} className="flex items-center gap-3 border-t border-[var(--rz-border)] py-3"><Photo src={product.imageUrl} alt={product.name} className="h-12 w-12 rounded-lg" illustrative={false}/><div className="min-w-0 flex-1"><p className="truncate text-sm">{product.name}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.category}</p></div><span className="text-right text-xs text-[var(--rz-muted)]">{product.stock} units<br/>{stockLabel(product, products)}</span></div>)}<p className="mt-3 text-xs leading-5 text-[var(--rz-muted)]">Low-stock threshold: 5 units. Relative excess is compared with the category median, not a demand forecast.</p></section>
          </div>

          <section id="overview-copilot" className={`${panel} mb-6 scroll-mt-6`}><div className="mb-4 flex items-center gap-3 text-[var(--rz-orange)]"><Icon name="spark" /><span className="text-xs uppercase tracking-widest">Operations copilot · AI-backed workflow</span></div><h2 className="mb-3 text-xl">What should we prepare?</h2><form onSubmit={event => void submitCopilot(event)}><textarea aria-label="Operations request" value={request} onChange={event => setRequest(event.target.value)} placeholder="Create a remote-work bundle, or prepare a creator kit…" className="min-h-24 w-full rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-4 text-sm"/><div className="mt-4 flex flex-wrap items-center justify-between gap-4"><Button disabled={!request.trim()}>Send to operations agent →</Button></div>{copilotError && <p role="alert" className="mt-3 text-sm text-red-700">{copilotError}</p>}</form><p className="mt-3 text-xs leading-5 text-[var(--rz-muted)]">Requests are processed by the server workflow and recorded in the shared approval queue. Policy checks and human approval remain required.</p></section>

          <section className={`${panel} mb-6`}><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg">Catalog-based opportunities</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">Suggestions use recorded complementary relationships, not co-purchase claims.</p></div></div><div className="grid gap-4 lg:grid-cols-2">{[bundle, creatorBundle].map(proposal => { const checks = checkProposal(proposal, rules, products); const ready = checks.every(check => check.passed); return <article key={proposal.id} className="rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-4"><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-orange)]">Demo proposal template</p><h3 className="mt-2 text-lg font-semibold">{proposal.name}</h3><p className="mt-2 text-sm leading-6 text-[var(--rz-muted)]">{proposal.explanation}</p><div className="my-4 flex gap-2">{proposal.items.map(item => { const product = products.find(candidate => candidate.id === item.productId); return product ? <Photo key={item.productId} src={product.imageUrl} alt={product.name} className="h-16 w-16 rounded-lg" illustrative={false}/> : null })}</div><p className="mb-3 text-xs text-[var(--rz-muted)]">{ready ? "Current policy checks pass." : "Policy review required."} {checks.filter(check => !check.passed).map(check => check.rule).join(" · ")}</p><Button onClick={() => void prepareOpportunity(proposal)}>Prepare for approval →</Button></article>})}</div></section>

          <div className="mb-6 grid gap-6 lg:grid-cols-2"><section className={panel}><h2 className="text-lg">Unmet demand signals</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">No-match requests recorded in this browser session.</p>{getTrackedEvents().filter(event => event.type === "no_match").length ? getTrackedEvents().filter(event => event.type === "no_match").slice(-5).reverse().map((event, index) => <p key={`${event.query}-${index}`} className="mt-3 border-t border-[var(--rz-border)] pt-3 text-sm">{event.query}</p>) : <p className="mt-4 text-sm text-[var(--rz-muted)]">No unanswered shopping requests recorded yet.</p>}</section><section className={panel}><h2 className="text-lg">Recent recorded activity</h2>{activity.slice(0, 5).length ? activity.slice(0, 5).map(event => <button key={event.id} onClick={() => { const run = runs.find(item => item.id === event.runId); if (run) openRun(run) }} className="block min-h-12 w-full border-t border-[var(--rz-border)] py-3 text-left"><span className="block text-xs text-[var(--rz-muted)]">{event.runId} · {new Date(event.at).toLocaleString()}</span><span className="mt-1 block text-sm">{event.step}</span></button>) : <p className="mt-4 text-sm text-[var(--rz-muted)]">No recorded activity yet.</p>}</section></div>

          <section className={panel}><h2 className="text-lg">What-if discount simulator</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">Preview only. Uses the existing policy engine and does not change prices or publish a bundle.</p><div className="mt-4 grid gap-4 md:grid-cols-[1fr_2fr]"><label className="text-sm">Demo proposal<select value={previewTemplate} onChange={event => setPreviewTemplate(event.target.value as "remote" | "creator")} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"><option value="remote">Remote-work essentials</option><option value="creator">Creator starter kit</option></select></label><label className="text-sm">Discount preview: {whatIfDiscount}%<input type="range" min="0" max={rules.maxDiscountPct} value={whatIfDiscount} onChange={event => setWhatIfDiscount(Number(event.target.value))} className="mt-3 w-full accent-[var(--rz-orange)]"/></label></div><div className="mt-4 grid gap-2 sm:grid-cols-2">{previewDiscountChecks.map(check => <div key={check.rule} className="rounded-lg border border-[var(--rz-border)] p-3"><p className={`text-sm font-semibold ${check.passed ? "text-emerald-700" : "text-red-700"}`}>{check.passed ? "PASS" : "BLOCKED"} · {check.rule}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{check.detail}</p></div>)}</div></section>
        </>}

        {tab === "Catalog" && <section className="space-y-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Customer-facing catalog</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">Merchandising view · the same records shown in the storefront.</p></div><div className="flex flex-wrap gap-2"><input aria-label="Search catalog" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name or brand" className="min-h-11 min-w-0 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"/><select aria-label="Catalog category" value={category} onChange={event => setCategory(event.target.value)} className="min-h-11 max-w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"><option value="All">All categories</option>{categories.map(item => <option key={item}>{item}</option>)}</select></div></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{filtered.map(product => { const completeness = contentCompleteness(product); const attributes = Object.entries(product.specs).slice(0, 3); return <article key={product.id} className="overflow-hidden rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)]"><Photo src={product.imageUrl} alt={product.name} className="aspect-[4/3] w-full"/><div className="p-4"><div className="flex items-start justify-between gap-2"><p className="text-xs text-[var(--rz-muted)]">{product.brand} · {product.category}</p><span className="rounded-full bg-[var(--rz-green)] px-2 py-1 text-xs font-medium text-white">Published</span></div><h3 className="mt-2 min-h-11 text-base font-semibold">{product.name}</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.kind} · {money(product.priceCents)}</p><div className="my-4 space-y-2 border-y border-[var(--rz-border)] py-3">{attributes.map(([key, value]) => <p key={key} className="flex justify-between gap-3 text-xs"><span className="text-[var(--rz-muted)]">{key}</span><span className="text-right text-[var(--rz-text)]">{value}</span></p>)}</div><div className="flex items-center justify-between gap-2"><span className={`text-xs font-medium ${completeness.complete === completeness.total ? "text-emerald-700" : "text-amber-700"}`}>Content {completeness.complete}/{completeness.total} checks</span><button onClick={() => openEdit(product, "catalog")} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Edit price / stock</button></div><p className="mt-2 text-xs text-[var(--rz-muted)]">{product.stock > 0 ? `${product.stock} units available` : "Out of stock"} · Shared customer catalog</p></div></article>})}</div>{!filtered.length && <div className={`${panel} py-12 text-center text-sm text-[var(--rz-muted)]`}>No catalog records match. Clear search or change category.</div>}</section>}

        {tab === "Inventory" && <section className="space-y-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Inventory operations</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">Operational stock snapshot · not a demand forecast.</p></div><div className="flex flex-wrap gap-2"><input aria-label="Search inventory" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search product" className="min-h-11 min-w-0 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"/><select aria-label="Inventory category" value={category} onChange={event => setCategory(event.target.value)} className="min-h-11 max-w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"><option value="All">All categories</option>{categories.map(item => <option key={item}>{item}</option>)}</select></div></div><div className="grid gap-3 sm:grid-cols-3"><article className={panel}><p className="text-xs text-[var(--rz-muted)]">Low stock · ≤ 5 units</p><p className="mt-2 font-display text-3xl">{low.length}</p></article><article className={panel}><p className="text-xs text-[var(--rz-muted)]">Out of stock</p><p className="mt-2 font-display text-3xl">{outOfStock.length}</p></article><article className={panel}><p className="text-xs text-[var(--rz-muted)]">Relative excess · &gt; 2× category median</p><p className="mt-2 font-display text-3xl">{excess.length}</p></article></div><div className={`${panel} overflow-hidden`}><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead><tr className="border-b border-[var(--rz-border)] text-xs text-[var(--rz-muted)]">{["Product", "On hand", "Reserved", "Reorder point", "Days cover", "Stock alert", "Quick adjust"].map(label => <th key={label} className="px-3 pb-4 font-medium">{label}</th>)}</tr></thead><tbody>{filtered.map(product => <tr key={product.id} className="border-b border-[var(--rz-border)] last:border-0"><td className="px-3 py-3"><div className="flex items-center gap-3"><Photo src={product.imageUrl} alt={product.name} className="h-12 w-12 rounded-lg" illustrative={false}/><div className="min-w-0"><p className="max-w-64 truncate font-medium">{product.name}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.category}</p></div></div></td><td className="px-3 py-3 font-semibold tabular-nums">{product.stock}</td><td className="px-3 py-3 text-[var(--rz-muted)]" title="Reserved units are not present in the supplied data model">Not recorded</td><td className="px-3 py-3">5 units</td><td className="px-3 py-3 text-[var(--rz-muted)]" title="No timestamped demand series is available">Not derivable</td><td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1.5 text-xs ${product.stock <= 0 ? "bg-red-100 text-red-800" : product.stock <= 5 ? "bg-amber-100 text-amber-800" : isRelativeExcess(product, products) ? "bg-orange-100 text-orange-800" : "bg-emerald-100 text-emerald-800"}`}>{stockLabel(product, products)}</span></td><td className="px-3 py-3"><button onClick={() => openEdit(product, "stock")} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Adjust stock</button></td></tr>)}</tbody></table></div>{!filtered.length && <p className="py-10 text-center text-sm text-[var(--rz-muted)]">No inventory records match the current filters.</p>}<p className="mt-4 text-xs leading-5 text-[var(--rz-muted)]">Reserved units and days of cover are not available in the supplied schema and are intentionally not estimated. Reorder point uses the existing 5-unit low-stock threshold. Relative excess is a category-median heuristic only.</p></div></section>}

        {tab === "Approvals" && <section className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Human approval queue</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">Approvals re-check the latest policy and current catalog stock.</p></div><span className="rounded-full bg-[var(--rz-green)] px-3 py-2 text-xs text-white">{pending.length} awaiting review</span></div><div className="flex flex-wrap gap-2">{runs.map(run => <button key={run.id} aria-pressed={run.id === selected?.id} onClick={() => setSelectedId(run.id)} className={`min-h-11 rounded-xl border px-3 text-xs ${run.id === selected?.id ? "border-[var(--rz-green)] bg-[var(--rz-green)] text-white" : "border-[var(--rz-border)] text-[var(--rz-muted)]"}`}>{run.id} · {run.status.replace(/_/g, " ")}</button>)}</div>{selected ? <RunDetail key={selected.id} run={selected} checks={checkProposal(selected.proposal, rules, products)} products={products} onApprove={props.onApprove} onReject={props.onReject} onRetry={props.onRetry} onEditProposal={props.onEditProposal}/> : <div className={`${panel} py-12 text-center text-sm text-[var(--rz-muted)]`}>No workflow runs have been recorded.</div>}<section className={panel}><h2 className="mb-5 text-lg">Recorded activity history</h2>{activity.length ? activity.map(event => <article key={event.id} className="grid gap-3 border-t border-[var(--rz-border)] py-4 md:grid-cols-[170px_1fr]"><time className="text-xs text-[var(--rz-muted)]">{new Date(event.at).toLocaleString()}</time><div><button onClick={() => setSelectedId(event.runId)} className="text-left text-sm font-medium hover:text-[var(--rz-orange)]">{event.runId} · {event.step}</button><p className="mt-1 text-sm leading-6 text-[var(--rz-muted)]">{event.message}</p></div></article>) : <p className="text-sm text-[var(--rz-muted)]">No activity events recorded.</p>}</section></section>}

        {tab === "AI Hub" && <ErrorBoundary label="AI Hub"><AIHubPanel operatorToken={operatorToken} onOperatorTokenChange={onOperatorTokenChange} /></ErrorBoundary>}

        {tab === "Insights" && <AnalyticsPanel products={products} runs={runs} synthetic={!persisted}/>}

        {tab === "Rules" && <section className="space-y-6"><div className="grid gap-6 xl:grid-cols-[.8fr_1.2fr]"><section className={panel}><h2 className="text-xl font-semibold">Commercial guardrails</h2><p className="mt-2 text-sm leading-6 text-[var(--rz-muted)]">These rules apply to all new bundle proposals across the catalog. Approvals always revalidate the active rules.</p><div className="mt-6 space-y-5"><label className="block text-sm">Minimum margin · 0–95%<input type="number" min="0" max="95" step="0.5" aria-label="Minimum margin percent" value={Number.isNaN(draft.minMarginPct) ? "" : draft.minMarginPct} onChange={event => { setSaved(false); setDraft(current => ({ ...current, minMarginPct: event.target.value === "" ? NaN : Number(event.target.value) })) }} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"/></label><label className="block text-sm">Maximum discount · 0–90%<input type="number" min="0" max="90" step="0.5" aria-label="Maximum discount percent" value={Number.isNaN(draft.maxDiscountPct) ? "" : draft.maxDiscountPct} onChange={event => { setSaved(false); setDraft(current => ({ ...current, maxDiscountPct: event.target.value === "" ? NaN : Number(event.target.value) })) }} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"/></label></div><div className="mt-6 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Bundle discount tiers · seller-configured</h3><p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">A tier matches distinct product count and category mix. The server caps it by maximum discount and rejects it if minimum margin fails. No tiers means no bundle discount.</p><div className="mt-3 space-y-2">{(draft.bundleDiscountTiers ?? []).map((tier, index) => <div key={tier.id} className="grid gap-2 rounded-xl border border-[var(--rz-border)] p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"><p className="text-xs text-[var(--rz-muted)] sm:col-span-4">{tier.id}</p><p className="text-xs">{tier.minItemCount}+ products</p><p className="text-xs">{tier.minCategoryCount}+ categories</p><p className="text-xs">{tier.discountPct}% requested discount</p><button aria-label={`Remove bundle discount tier ${index + 1}`} onClick={() => { setSaved(false); setDraft(current => ({ ...current, bundleDiscountTiers: (current.bundleDiscountTiers ?? []).filter(item => item.id !== tier.id) })) }} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-2 text-xs">Remove</button></div>)}</div><div className="mt-3 grid gap-2 sm:grid-cols-4"><label className="text-xs">Min. products<input aria-label="Tier minimum product count" type="number" min="2" max="20" value={tierMinItems} onChange={event => setTierMinItems(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2"/></label><label className="text-xs">Min. categories<input aria-label="Tier minimum category count" type="number" min="1" max="20" value={tierMinCategories} onChange={event => setTierMinCategories(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2"/></label><label className="text-xs">Discount %<input aria-label="Tier discount percentage" type="number" min="0" max="90" step="0.5" value={tierDiscount} onChange={event => setTierDiscount(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2"/></label><button onClick={addBundleTier} disabled={(draft.bundleDiscountTiers ?? []).length >= 20 || !tierMinItems || !tierMinCategories || !tierDiscount || !Number.isInteger(Number(tierMinItems)) || Number(tierMinItems) < 2 || Number(tierMinItems) > 20 || !Number.isInteger(Number(tierMinCategories)) || Number(tierMinCategories) < 1 || Number(tierMinCategories) > Number(tierMinItems) || !Number.isFinite(Number(tierDiscount)) || Number(tierDiscount) < 0 || Number(tierDiscount) > 90} className="mt-4 min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Add tier</button></div></div>{invalidRules && <p role="alert" className="mt-4 text-sm text-red-700">Check margin, maximum discount and each seller tier. Tier product count must be at least 2 and category count cannot exceed product count.</p>}<p className="mt-5 rounded-xl bg-[var(--rz-bg)] p-3 text-xs text-[var(--rz-muted)]">Scope: all new bundle proposals and all subsequent approval decisions. Existing published bundles are not retroactively withdrawn.</p><Button disabled={invalidRules || JSON.stringify(draft) === JSON.stringify(rules)} onClick={() => { setSaveError(""); setConfirm(true) }} className="mt-6">Review rule changes →</Button>{saved && <p role="status" className="mt-4 text-sm text-emerald-700">Rules saved {persisted ? "to the connected database" : "in this demo session"}.</p>}{saveError && <p role="alert" className="mt-4 text-sm text-red-700">{saveError}</p>}</section>

          <section className={panel}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">What would this change block?</h2><p className="mt-2 text-sm text-[var(--rz-muted)]">Preview uses the existing `checkProposal` policy engine; no duplicate rule logic.</p></div><select aria-label="Select a proposal to preview" value={previewTemplate} onChange={event => setPreviewTemplate(event.target.value as "remote" | "creator")} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"><option value="remote">Remote-work bundle</option><option value="creator">Creator starter kit</option></select></div><div className="mt-5 space-y-3">{proposedPreviewChecks.map(check => { const before = currentPreviewChecks.find(item => item.rule === check.rule); const changedToBlocked = Boolean(before?.passed && !check.passed); return <div key={check.rule} className="rounded-xl border border-[var(--rz-border)] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{check.rule === "Margin" ? "Commercial margin" : check.rule}</p><span className={`text-xs font-semibold ${check.passed ? "text-emerald-700" : "text-red-700"}`}>{check.passed ? "PASS" : "BLOCKED"}</span></div><p className="mt-1 text-xs text-[var(--rz-muted)]">Current: {before?.passed ? "Pass" : "Blocked"} · Proposed: {check.passed ? "Pass" : "Blocked"}</p>{changedToBlocked && <p className="mt-1 text-xs font-medium text-red-700">This rule change would block the selected proposal.</p>}<p className="mt-1 text-xs text-[var(--rz-muted)]">{check.rule === "Margin" ? (check.passed ? "Commercial margin guardrail passes." : "Commercial margin guardrail would block publication.") : check.detail}</p></div>})}</div><div className="mt-6 border-t border-[var(--rz-border)] pt-5"><label className="block text-sm">Discount scenario: {whatIfDiscount}%<input type="range" min="0" max="90" value={whatIfDiscount} onChange={event => setWhatIfDiscount(Number(event.target.value))} className="mt-3 w-full accent-[var(--rz-orange)]"/></label><div className="mt-3 flex flex-wrap gap-2">{previewDiscountChecks.map(check => <span key={check.rule} className={`rounded-full px-3 py-2 text-xs ${check.passed ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"}`}>{check.rule}: {check.passed ? "Pass" : "Blocked"}</span>)}</div></div></section></div></section>}
      </div>
    </main>

    {confirm && <Modal title="Confirm commercial rule changes" onClose={() => !savingRules && setConfirm(false)}><p className="my-5 text-sm">Minimum margin: {rules.minMarginPct}% → {draft.minMarginPct}%<br/>Maximum discount: {rules.maxDiscountPct}% → {draft.maxDiscountPct}%<br/>Bundle discount tiers: {rules.bundleDiscountTiers?.length ?? 0} → {draft.bundleDiscountTiers?.length ?? 0}</p><p className="mb-6 text-sm text-[var(--rz-muted)]">Scope: all new bundle proposals. Every approval will re-check the latest saved policy.</p>{saveError && <p role="alert" className="mb-4 text-sm text-red-700">{saveError}</p>}<div className="flex flex-wrap gap-3"><button disabled={savingRules} onClick={() => setConfirm(false)} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Cancel</button><Button disabled={savingRules || invalidRules} onClick={() => void saveRules()}>{savingRules ? "Saving…" : "Confirm & save rules"}</Button></div></Modal>}

    {edit && <Modal title={editMode === "stock" ? `Quick stock adjustment · ${edit.name}` : `Edit catalog record · ${edit.name}`} onClose={() => !saving && setEdit(null)}><p className="mb-5 text-sm text-[var(--rz-muted)]">{editMode === "stock" ? "Adjust on-hand stock only. Reserved units and days cover are not available in the supplied data." : "Price and stock edits update the shared merchant and customer catalog."}</p><div className="space-y-4">{editMode === "catalog" && <label className="flex items-center justify-between gap-4 text-sm">Retail price · USD<input aria-label="Retail price" type="number" min="5" max="2500" step=".01" value={price} onChange={event => setPrice(event.target.value)} className="min-h-11 w-32 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"/></label>}<label className="flex items-center justify-between gap-4 text-sm">On-hand stock · units<input aria-label="Stock units" type="number" min="0" max="999" value={stock} onChange={event => setStock(event.target.value)} className="min-h-11 w-32 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"/></label></div>{invalidProduct && <p className="mt-4 text-sm text-red-700">{editMode === "stock" ? "Stock must be a whole number from 0–999." : "Price must be $5–$2,500; stock must be a whole number from 0–999."}</p>}{editError && <p role="alert" className="mt-4 text-sm text-red-700">{editError}</p>}<Button disabled={invalidProduct || saving} className="mt-6" onClick={async () => { setSaving(true); setEditError(null); const nextPrice = editMode === "stock" ? edit.priceCents : Math.round(+price * 100); const error = await props.onEditProduct(edit.id, nextPrice, +stock); setSaving(false); if (error) setEditError(error); else setEdit(null) }}>{saving ? "Saving…" : editMode === "stock" ? "Save stock adjustment" : "Save catalog changes"}</Button></Modal>}
  </div>
}
