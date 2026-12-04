"use client"

import { useState } from "react"
import type { MerchantProduct, Proposal, Rules, Run } from "../../types"
import { categories, money, orders, checkProposal, bundle, creatorBundle } from "../../data/api"
import { Badge, Button, Modal, Photo, Wordmark } from "../shared/UI"
import Icon from "../shared/Icon"
import RunDetail from "../ops/RunDetail"
import { getTrackedEvents } from "../../data/events"

type Props = {
  products: MerchantProduct[]
  runs: Run[]
  rules: Rules
  bundles: Proposal[]
  onSaveRules: (rules: Rules) => void
  onSubmitRequest: (request: string, failure: boolean) => void
  onApprove: (id: string, note: string) => void
  onReject: (id: string, note: string) => void
  onRetry: (id: string) => void
  onEditProposal: (id: string, proposal: Proposal) => void
  onEditProduct: (id: string, priceCents: number, stock: number) => void
  onExit: () => void
}

const navigation = [
  ["Overview", "grid"], ["Inventory", "inventory"], ["Catalog", "search"], ["Opportunities", "spark"],
  ["Copilot", "spark"], ["Approvals", "shield"], ["Insights", "compare"], ["Rules", "menu"], ["Activity", "timeline"],
] as const

export default function Workspace(props: Props) {
  const { products, runs, rules, bundles, onSaveRules, onSubmitRequest, onExit } = props
  const [tab, setTab] = useState("Overview")
  const [category, setCategory] = useState("All")
  const [query, setQuery] = useState("")
  const [request, setRequest] = useState("")
  const [failure, setFailure] = useState(false)
  const [draft, setDraft] = useState(rules)
  const [confirm, setConfirm] = useState(false)
  const [saved, setSaved] = useState(false)
  const [selectedId, setSelectedId] = useState(runs[0]?.id)
  const [edit, setEdit] = useState<MerchantProduct | null>(null)
  const [price, setPrice] = useState("")
  const [stock, setStock] = useState("")
  const [whatIfDiscount, setWhatIfDiscount] = useState(0)
  const unmetDemand = getTrackedEvents().filter(e => e.type === "no_match")
  const low = products.filter(p => p.stock <= 5)
  const pending = runs.filter(r => r.status === "awaiting_approval")
  const invalid = !Number.isFinite(draft.minMarginPct) || !Number.isFinite(draft.maxDiscountPct) || draft.minMarginPct < 0 || draft.minMarginPct > 95 || draft.maxDiscountPct < 0 || draft.maxDiscountPct > 90
  const selected = runs.find(r => r.id === selectedId) ?? runs[0]
  const invalidProduct = price === "" || stock === "" || !Number.isFinite(+price) || +price < 5 || +price > 2500 || !Number.isInteger(+stock) || +stock < 0 || +stock > 999
  const choose = (t: string) => { setTab(t); window.scrollTo({ top: 0 }) }
  const openRun = (r: Run) => { setSelectedId(r.id); choose("Approvals") }
  const filtered = products.filter(p => (category === "All" || p.category === category) && `${p.name} ${p.brand}`.toLowerCase().includes(query.toLowerCase()))

  return (
    <div className="min-h-screen bg-[var(--rz-bg)] text-[var(--rz-text)] md:flex">
      <aside className="flex shrink-0 flex-col border-b border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 md:sticky md:top-0 md:h-screen md:w-60 md:border-b-0 md:border-r md:p-6">
        <button onClick={onExit} aria-label="REZLEE storefront" className="min-h-11 text-left">
          <Wordmark />
        </button>
        <div className="mb-6 mt-7 flex items-center gap-3 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-3">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#e85706] text-sm">R</span>
          <div>
            <p className="text-sm font-medium">REZLEE Store</p>
            <p className="text-xs text-[var(--rz-muted)]">Demo workspace</p>
          </div>
        </div>
        <p className="mb-3 text-xs uppercase tracking-[.15em] text-[var(--rz-muted)]">Commercial operations</p>
        <nav aria-label="Merchant" className="flex gap-1 overflow-x-auto md:flex-col">
          {navigation.map(([t, icon]) => (
            <button key={t} onClick={() => choose(t)} aria-current={tab === t ? "page" : undefined} className={`flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-left text-sm ${tab === t ? "bg-[#e85706] font-medium text-white" : "text-[var(--rz-muted)] hover:bg-[var(--rz-surface)]"}`}>
              <Icon name={icon} size={18} />
              {t}
              {t === "Approvals" && <span className="ml-auto rounded bg-white/15 px-2 text-xs">{pending.length}</span>}
            </button>
          ))}
        </nav>
        <div className="mt-auto pt-7">
          <button onClick={onExit} className="flex min-h-11 items-center gap-2 text-sm text-[var(--rz-muted)]">→ View customer store</button>
          <div className="mt-4 border-t border-[var(--rz-border)]/20 pt-4">
            <p className="text-sm">Alex Morgan <span className="ml-2 text-xs text-[var(--rz-muted)]">Demo owner</span></p>
            <p className="mt-2 text-xs text-[var(--rz-muted)]">In-memory prototype · Not connected</p>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="flex min-h-20 flex-wrap items-center justify-between gap-3 border-b border-[var(--rz-border)] px-5 md:px-9">
          <p className="text-sm text-[var(--rz-muted)]">Workspace <span className="px-3 text-[var(--rz-muted)]">/</span><span className="text-[var(--rz-text-strong)]">{tab}</span></p>
          <Badge />
        </header>
        <div className="mx-auto max-w-[1500px] p-5 md:p-9">
          <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="mb-2 text-xs uppercase tracking-[.15em] text-[#e96a2d]">Intelligence. With oversight.</p>
              <h1 className="font-display text-3xl font-medium tracking-tight md:text-4xl">{tab === "Overview" ? "Your business, in focus." : tab === "Copilot" ? "From opportunity to action." : tab === "Opportunities" ? "Better together. Better business." : tab}</h1>
              <p className="mt-3 text-sm text-[var(--rz-muted)]">{tab === "Overview" ? "A shared view of your catalog, inventory, and decisions that need you." : "Connected to the same demo catalog your customers explore."}</p>
            </div>
            {tab === "Overview" && <Button onClick={() => choose("Copilot")}>Open operations copilot <Icon name="arrow" size={16} /></Button>}
          </div>

          {tab === "Overview" && (
            <>
              <section className="mb-6 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-[var(--rz-border)] bg-gradient-to-r from-[#123b33] to-[#0d2b26] p-6">
                <div className="flex items-start gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#e85706]"><Icon name="spark" /></span>
                  <div>
                    <h2 className="text-lg font-medium">Your next best action is ready.</h2>
                    <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--rz-muted)]">{pending.length} proposal awaiting review. {low.length} products need stock attention. Every action is grounded in your current demo data.</p>
                  </div>
                </div>
                <button onClick={() => choose("Approvals")} className="min-h-11 rounded-lg border border-[#52766a] px-4 text-sm">Review proposals →</button>
              </section>

              <div className="mb-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                {[["Catalog products", products.length, `Across ${new Set(products.map(p => p.category)).size} technology groups`], ["Low-stock alerts", low.length, "At or below five units"], ["Awaiting approval", pending.length, "Human decision required"], ["Published bundles", bundles.length, "Available in the customer store"]].map(([k, v, sub]) => (
                  <article className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6" key={k}>
                    <p className="text-sm text-[var(--rz-muted)]">{k}</p>
                    <strong className="my-4 block font-display text-4xl font-medium">{v}</strong>
                    <p className="text-xs text-[var(--rz-muted)]">{sub}</p>
                  </article>
                ))}
              </div>

              <section className="mb-6 grid gap-5 lg:grid-cols-2">
                <article className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6">
                  <h2 className="mb-4 text-lg">Stock by category</h2>
                  <div className="space-y-3">{categories.map(c => {
                    const count = products.filter(p => p.category === c).reduce((n, p) => n + p.stock, 0)
                    const max = Math.max(1, ...categories.map(x => products.filter(p => p.category === x).reduce((n, p) => n + p.stock, 0)))
                    return (
                      <div key={c}>
                        <div className="mb-1 flex justify-between text-xs"><span>{c}</span><b>{count} units</b></div>
                        <div className="h-2 overflow-hidden rounded-full bg-[var(--rz-border)]/20"><div className="h-full rounded-full bg-[#e85706]" style={{ width: `${count / max * 100}%` }} /></div>
                      </div>
                    )
                  })}</div>
                </article>
                <article className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6">
                  <h2 className="mb-4 text-lg">Inventory health</h2>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[{ k: "Healthy", n: products.filter(p => p.stock > 5).length, c: "#4fb59b" }, { k: "Low", n: products.filter(p => p.stock > 0 && p.stock <= 5).length, c: "#e9a23b" }, { k: "Out", n: products.filter(p => p.stock === 0).length, c: "#e85706" }].map(x => (
                      <div key={x.k} className="rounded-xl bg-[var(--rz-surface)]/50 p-3">
                        <strong className="block text-3xl" style={{ color: x.c }}>{x.n}</strong>
                        <span className="text-xs text-[var(--rz-muted)]">{x.k}</span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-4 text-xs leading-5 text-[var(--rz-muted)]">Computed from the current synthetic catalog. Product counts, not stock-unit counts.</p>
                </article>
              </section>

              <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
                <section className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6">
                  <div className="mb-4 flex justify-between">
                    <h2 className="text-lg">Decision queue</h2>
                    <button onClick={() => choose("Approvals")} className="min-h-11 text-xs text-[#c2b3ff]">View all →</button>
                  </div>
                  {runs.slice(0, 4).map(r => (
                    <button key={r.id} onClick={() => openRun(r)} className="flex min-h-20 w-full flex-wrap items-center justify-between gap-3 border-t border-[var(--rz-border)]/20 py-4 text-left">
                      <span>
                        <span className="block text-xs text-[var(--rz-muted)]">{r.id}</span>
                        <span className="mt-1 block text-sm">{r.request}</span>
                      </span>
                      <span className={`rounded-full px-3 py-2 text-xs ${r.status === "awaiting_approval" ? "bg-[#443958] text-[#e7d6ff]" : "bg-[var(--rz-border)]/20 text-[var(--rz-muted)]"}`}>{r.status.replace(/_/g, " ")}</span>
                    </button>
                  ))}
                </section>
                <section className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6">
                  <div className="mb-5 flex justify-between">
                    <h2 className="text-lg">Inventory attention</h2>
                    <button onClick={() => choose("Inventory")} className="min-h-11 text-xs text-[#c2b3ff]">Manage →</button>
                  </div>
                  {low.map(p => (
                    <div key={p.id} className="flex items-center gap-3 border-t border-[var(--rz-border)]/20 py-4">
                      <Photo src={p.imageUrl} alt={p.name} className="h-12 w-12 rounded-lg" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm">{p.name}</p>
                        <p className="mt-1 text-xs text-[var(--rz-muted)]">{p.kind}</p>
                      </div>
                      <span className="text-sm text-[#f0a36d]">{p.stock} left</span>
                    </div>
                  ))}
                  <p className="mt-4 text-xs leading-5 text-[var(--rz-muted)]">No forecasts or replenishment claims. Alerts reflect catalog stock only.</p>
                </section>
              </div>
            </>
          )}

          {(tab === "Inventory" || tab === "Catalog") && (
            <section className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <h2 className="text-xl">{tab === "Catalog" ? "Manage the shared catalog" : "Stock and unit economics"}</h2>
                <div className="flex min-w-0 flex-wrap gap-3">
                  <input aria-label="Search inventory" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name or brand" className="min-h-11 min-w-0 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm" />
                  <select aria-label="Inventory category" value={category} onChange={e => setCategory(e.target.value)} className="min-h-11 max-w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm">
                    {["All", ...categories].map(c => <option key={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[750px] text-left text-sm">
                  <thead className="text-[var(--rz-muted)]">
                    <tr>{["Product", "Stock", "Price", "Cost", "Margin", "Action"].map(c => <th key={c} className="pb-4 font-medium">{c}</th>)}</tr>
                  </thead>
                  <tbody>
                    {filtered.map(p => (
                      <tr key={p.id} className={`border-t border-[var(--rz-border)]/20 ${p.stock <= 5 ? "bg-[#ffbe9f]/10" : ""}`}>
                        <td className="flex items-center gap-3 py-4">
                          <Photo src={p.imageUrl} alt={p.name} className="h-12 w-12 rounded-lg" />
                          <div>
                            {p.name}<span className="mt-1 block text-xs text-[var(--rz-muted)]">{p.brand} · {p.kind}</span>
                          </div>
                        </td>
                        <td className={p.stock <= 5 ? "text-[#f0a36d]" : ""}>{p.stock}{p.stock <= 5 && " · Low"}</td>
                        <td>{money(p.priceCents)}</td>
                        <td>{money(p.costCents)}</td>
                        <td>{((p.priceCents - p.costCents) / p.priceCents * 100).toFixed(1)}%</td>
                        <td>
                          <button onClick={() => { setEdit(p); setPrice((p.priceCents / 100).toString()); setStock(p.stock.toString()) }} className="min-h-11 text-[#c2b3ff] underline">Edit</button>
                        </td>
                      </tr>
                    ))}
                    {!filtered.length && <p className="py-12 text-center text-[var(--rz-muted)]">No catalog records match. Clear search or change category.</p>}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tab === "Opportunities" && (
            <div className="grid gap-5 lg:grid-cols-2">
              {[bundle, creatorBundle].map(p => {
                const checks = checkProposal(p, rules, products)
                const valid = checks.every(c => c.passed)
                return (
                  <section key={p.id} className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6">
                    <p className="text-xs uppercase tracking-widest text-[#baa7ff]">Catalog-derived opportunity</p>
                    <h2 className="mb-4 mt-3 text-2xl">{p.name}</h2>
                    <p className="mb-5 text-sm leading-6 text-[var(--rz-muted)]">{p.explanation}</p>
                    <div className="mb-5 flex gap-3">
                      {p.items.map(i => {
                        const prod = products.find(p => p.id === i.productId)
                        return prod ? <Photo key={i.productId} src={prod.imageUrl} alt={prod.name} className="aspect-square w-20 rounded-xl" /> : null
                      })}
                    </div>
                    <p className="mb-3 text-sm">{valid ? "All current policy checks pass." : "Policy review needed."} No co-purchase evidence is available; opportunity uses complementary catalog relationships only.</p>
                    <div className="mb-4 space-y-1 text-xs text-[var(--rz-muted)]">{checks.map(c => <p key={c.rule}>{c.passed ? "✓" : "✕"} {c.rule}: {c.detail}</p>)}</div>
                    <Button onClick={() => { onSubmitRequest(`Create ${p.id === "creator" ? "creator" : "remote-work"} bundle`, false); choose("Copilot") }}>Prepare proposal →</Button>
                  </section>
                )
              })}
                <section className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6 lg:col-span-2">
                  <h2 className="text-xl">Published to customer Bundle Studio</h2>
                  {bundles.map(p => <p key={p.id} className="mt-4 border-t border-[var(--rz-border)]/20 pt-4 text-sm">{p.name} · {p.items.length} items · {p.discountPct}% off · Available locally</p>)}
                </section>

                <section className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6 lg:col-span-2">
                  <h2 className="text-xl">Unmet demand</h2>
                  <p className="mt-1 text-xs text-[var(--rz-muted)]">Preview · no-match questions recorded in this browser session</p>
                  {unmetDemand.length ? unmetDemand.map((e, i) => <p key={i} className="mt-3 border-t border-[var(--rz-border)]/20 pt-3 text-sm">{e.query}</p>) : <p className="mt-4 text-sm text-[var(--rz-muted)]">No unanswered shopping requests recorded yet.</p>}
                </section>

                <section className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6 lg:col-span-2">
                  <h2 className="text-xl">What-if discount simulator</h2>
                  <p className="mt-1 text-xs text-[var(--rz-muted)]">Computed from the first catalog item and its recorded cost. Preview only; does not change prices.</p>
                  <label className="mt-4 block text-sm">Discount: {whatIfDiscount}%</label>
                  <input type="range" min="0" max={rules.maxDiscountPct} value={whatIfDiscount} onChange={e => setWhatIfDiscount(Number(e.target.value))} className="mt-3 w-full accent-[#e85706]" />
                  {products[0] && (
                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                      <div><span className="text-[var(--rz-muted)]">List price</span><b className="mt-1 block">{money(products[0].priceCents)}</b></div>
                      <div><span className="text-[var(--rz-muted)]">Simulated revenue</span><b className="mt-1 block">{money(Math.round(products[0].priceCents * (1 - whatIfDiscount / 100)))}</b></div>
                      <div><span className="text-[var(--rz-muted)]">Cost</span><b className="mt-1 block">{money(products[0].costCents)}</b></div>
                      <div><span className="text-[var(--rz-muted)]">Margin after discount</span><b className="mt-1 block">{(((products[0].priceCents * (1 - whatIfDiscount / 100) - products[0].costCents) / (products[0].priceCents * (1 - whatIfDiscount / 100))) * 100).toFixed(1)}%</b></div>
                    </div>
                  )}
                  <p className="mt-3 text-xs text-[var(--rz-muted)]">Rule limit: {rules.maxDiscountPct}% maximum discount · {rules.minMarginPct}% minimum margin.</p>
                </section>
              </div>
          )}

          {tab === "Copilot" && (
            <>
              <form className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6 mb-6" onSubmit={e => { e.preventDefault(); onSubmitRequest(request, failure); setRequest("") }}>
                <div className="mb-4 flex items-center gap-3 text-[#e96a2d]"><Icon name="spark" /><span className="text-xs uppercase tracking-widest">Operations copilot · Deterministic demo</span></div>
                <label htmlFor="merchant-request" className="mb-4 block text-xl">What should we put together?</label>
                <textarea id="merchant-request" value={request} onChange={e => setRequest(e.target.value)} placeholder="Create a remote-work bundle, or prepare a creator kit…" className="min-h-24 w-full rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-4 text-base" />
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                  <label className="flex min-h-11 items-center gap-2 text-sm text-[var(--rz-muted)]"><input type="checkbox" checked={failure} onChange={e => setFailure(e.target.checked)} /> Simulate provider failure</label>
                  <Button disabled={!request.trim()}>Evaluate & prepare proposal →</Button>
                </div>
                <p className="mt-4 text-xs leading-5 text-[var(--rz-muted)]">Uses two recorded bundle templates. Evaluation runs locally and immediately; no fake background reasoning or external execution.</p>
              </form>
              {runs[0] ? <RunDetail {...props} run={runs[0]} checks={checkProposal(runs[0].proposal, rules, products)} /> : <p>No proposals. Describe your goal to begin.</p>}
            </>
          )}
          {tab === "Approvals" && (
            <>
              <div className="mb-6 flex flex-wrap gap-2">
                {runs.map(r => (
                  <button key={r.id} aria-pressed={r.id === selected?.id} onClick={() => setSelectedId(r.id)} className={`min-h-11 rounded-xl border border-[var(--rz-border)] px-4 text-sm ${r.id === selected?.id ? "bg-[#e85706] text-white" : "text-[var(--rz-muted)]"}`}>
                    {r.id} · {r.status.replace(/_/g, " ")}
                  </button>
                ))}
              </div>
              {selected ? <RunDetail {...props} key={selected.id} run={selected} checks={checkProposal(selected.proposal, rules, products)} /> : <p>No pending proposals.</p>}
            </>
          )}
          {tab === "Insights" && (
            <>
              <div className="mb-6 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 text-sm text-[var(--rz-muted)]">Demonstration orders only. No live sales, growth forecasts, customer tracking, or inferred purchasing patterns.</div>
              <div className="grid gap-6 lg:grid-cols-2">
                <section className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6">
                  <h2 className="mb-5 text-xl">Units in demo order records</h2>
                  {orders.map(o => {
                    const p = products.find(p => p.id === o.productId)!
                    return (
                      <div key={o.id} className="mb-5">
                        <div className="mb-2 flex justify-between text-sm"><span>{p.name}</span><span>{o.qty} units</span></div>
                        <div className="h-2 rounded-full bg-[var(--rz-border)]/20"><div className="h-full rounded-full bg-[#a18bea]" style={{ width: `${o.qty / Math.max(...orders.map(o => o.qty)) * 100}%` }} /></div>
                      </div>
                    )
                  })}
                  <p className="mt-5 text-xs text-[var(--rz-muted)]">{orders.length} synthetic orders · {orders.reduce((s, o) => s + o.qty, 0)} total units. Not a sales forecast.</p>
                </section>
                <section className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6">
                  <h2 className="mb-5 text-xl">Inventory composition</h2>
                  {categories.map(c => {
                    const count = products.filter(p => p.category === c).length
                    return <div key={c} className="flex justify-between border-t border-[var(--rz-border)]/20 py-3 text-sm"><span>{c}</span><span>{count} products</span></div>
                  })}
                </section>
              </div>
            </>
          )}
          {tab === "Rules" && (
            <section className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6 max-w-2xl">
              <h2 className="mb-6 text-xl">Your guardrails. Applied before publishing.</h2>
              <div className="space-y-6">
                {["minMarginPct", "maxDiscountPct"].map((key, i) => (
                  <label key={key} className="flex flex-wrap items-center justify-between gap-4 text-sm">
                    {i === 0 ? "Minimum margin · 0–95%" : "Maximum discount · 0–90%"}
                    <input type="number" min="0" max={i === 0 ? 95 : 90} aria-label={key} value={Number.isNaN(draft[key]) ? "" : draft[key]} onChange={e => { setSaved(false); setDraft(d => ({ ...d, [key]: e.target.value === "" ? NaN : +e.target.value })) }} className="min-h-11 w-28 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3" />
                  </label>
                ))}
              </div>
              {invalid && <p role="alert" className="mt-5 text-sm text-[#e85706]">Enter margin 0–95 and discount 0–90.</p>}
              <Button disabled={invalid} onClick={() => setConfirm(true)} className="mt-8">Review rule changes →</Button>
              {saved && <p role="status" className="mt-5 text-sm">Rules saved in memory. Approvals re-check current policy.</p>}
            </section>
          )}
          {tab === "Activity" && (
            <section className="min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-5 md:p-6">
              <h2 className="mb-6 text-xl">Workflow & activity history</h2>
              {runs.flatMap(r => r.events.map((e, i) => ({ ...e, id: `${r.id}-${i}`, run: r.id }))).sort((a, b) => b.at.localeCompare(a.at)).map(e => (
                <article key={e.id} className="grid gap-3 border-t border-[var(--rz-border)]/20 py-5 md:grid-cols-[165px_1fr]">
                  <time className="text-xs text-[var(--rz-muted)]">{new Date(e.at).toLocaleString()}</time>
                  <div>
                    <h3 className="text-sm font-medium">{e.run} · {e.step}</h3>
                    <p className="mt-2 text-sm leading-6 text-[var(--rz-muted)]">{e.message}</p>
                  </div>
                </article>
              ))}
            </section>
          )}
        </div>
      </main>

      {confirm && (
        <Modal title="Confirm your guardrails" onClose={() => setConfirm(false)}>
          <p className="my-6">Minimum margin: {rules.minMarginPct}% → {draft.minMarginPct}%<br />Maximum discount: {rules.maxDiscountPct}% → {draft.maxDiscountPct}%</p>
          <p className="mb-6 text-sm text-[var(--rz-muted)]">Approvals always revalidate the latest rules. Already published bundles are not retroactively withdrawn.</p>
          <Button onClick={() => { onSaveRules(draft); setSaved(true); setConfirm(false) }}>Confirm rule changes</Button>
        </Modal>
      )}
      {edit && (
        <Modal title={`Edit ${edit.name}`} onClose={() => setEdit(null)}>
          <p className="mb-5 text-sm text-[var(--rz-muted)]">Changes update both merchant and customer views in this local session.</p>
          <div className="space-y-4">
            <label className="flex items-center justify-between gap-4 text-sm">Retail price · USD<input aria-label="Retail price" type="number" min="5" max="2500" step=".01" value={price} onChange={e => setPrice(e.target.value)} className="min-h-11 w-32 rounded-lg border border-[var(--rz-border)] p-3" /></label>
            <label className="flex items-center justify-between gap-4 text-sm">Stock · units<input aria-label="Stock units" type="number" min="0" max="999" value={stock} onChange={e => setStock(e.target.value)} className="min-h-11 w-32 rounded-lg border border-[var(--rz-border)] p-3" /></label>
          </div>
          {invalidProduct && <p className="mt-4 text-sm text-red-800">Price must be $5–$2,500; stock must be a whole number from 0–999.</p>}
          <Button disabled={invalidProduct} className="mt-6" onClick={() => { props.onEditProduct(edit.id, Math.round(+price * 100), +stock); setEdit(null) }}>Save to shared catalog</Button>
        </Modal>
      )}
    </div>
  )
}
