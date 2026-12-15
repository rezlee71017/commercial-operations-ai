"use client"

import { useMemo, useState } from "react"
import type { MerchantProduct, Rules, Run } from "../../types"
import { Button, Card, EmptyState } from "../shared/UI"
import { seedReviews } from "../../data/sample-feedback"

export default function SellerAIHelpers({ products, rules, runs, lowStockThreshold, reorderTarget, onSubmitRequest }: { products: MerchantProduct[]; rules: Rules; runs: Run[]; lowStockThreshold: number; reorderTarget: number; onSubmitRequest: (request: string) => Promise<void>|void }) {
  const [busy, setBusy] = useState("")
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const low = products.filter(product => !product.isSynthetic && product.stock > 0 && product.stock <= lowStockThreshold)
  const out = products.filter(product => !product.isSynthetic && product.stock <= 0)
  const belowMargin = products.flatMap(product => {
    if (product.isSynthetic || !product.costCents || product.priceCents <= 0) return []
    const margin = (product.priceCents - product.costCents) / product.priceCents * 100
    return margin < rules.minMarginPct ? [{ product, margin }] : []
  })
  const missingSpecs = products.filter(product => Object.keys(product.specs).length < 3)
  const fallbackImages = products.filter(product => product.imageUrl.includes("/fallback/"))
  const pairCounts = useMemo(() => {
    const pairs = new Map<string, { a: MerchantProduct; b: MerchantProduct }>()
    const byId = new Map(products.map(product => [product.id, product]))
    for (const product of products) for (const id of product.complementaryWith) {
      const other = byId.get(id)
      if (!other || product.id === other.id) continue
      const key = [product.id, other.id].sort().join("::")
      if (!pairs.has(key)) pairs.set(key, { a: product, b: other })
    }
    return [...pairs.values()].slice(0, 5)
  }, [products])
  const reviewCounts = { positive: seedReviews.filter(review => review.rating >= 4).length, critical: seedReviews.filter(review => review.rating <= 2).length, total: seedReviews.length }
  const submit = async (id: string, request: string) => {
    if (busy) return
    setBusy(id); setError(""); setNotice("")
    try { await onSubmitRequest(request); setNotice(`${id} request submitted to the existing review workflow.`) }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not submit the review request.") }
    finally { setBusy("") }
  }
  const panel = "min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5"
  return <section className="mt-6 space-y-4">
    <div><h2 className="text-xl font-semibold">AI operations helpers</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">Evidence-led suggestions from the current catalog and recorded workflow state. Every proposed change goes through the existing approval path.</p></div>
    <div className="grid gap-4 xl:grid-cols-2">
      <Card className={panel}><div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Daily briefing</h3><span className="text-xs text-[var(--rz-muted)]">Current snapshot</span></div><div className="mt-4 grid grid-cols-3 gap-2">{[["Low stock",low.length],["Out of stock",out.length],["Awaiting approval",runs.filter(run=>run.status==="awaiting_approval").length]].map(([label,value])=><div key={label} className="rounded-xl bg-[var(--rz-bg)] p-3"><p className="text-[10px] text-[var(--rz-muted)]">{label}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p></div>)}</div><p className="mt-3 text-xs text-[var(--rz-muted)]">Counts are derived from the current catalog and workflow queue; no forecast is included.</p><Button className="mt-4" disabled={Boolean(busy)} onClick={()=>void submit("briefing",`Prepare a daily seller briefing from current data. Low-stock product IDs: ${low.map(item=>item.id).join(", ")||"none"}. Out-of-stock product IDs: ${out.map(item=>item.id).join(", ")||"none"}. Pending run IDs: ${runs.filter(run=>run.status==="awaiting_approval").map(run=>run.id).join(", ")||"none"}. Do not invent metrics.`)}>{busy==="briefing"?"Preparing…":"Prepare briefing"}</Button></Card>
      <Card className={panel}><h3 className="font-semibold">Reorder planner</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Suggested quantities bring low-stock items to the configured reorder target. This is a rule-based suggestion, not a demand forecast.</p>{low.length ? <div className="mt-3 space-y-2">{low.slice(0,5).map(product=><div key={product.id} className="flex items-center justify-between gap-3 rounded-lg bg-[var(--rz-bg)] p-2 text-xs"><span className="min-w-0 flex-1">{product.name}<span className="block text-[var(--rz-muted)]">On hand: {product.stock}</span></span><strong>+{Math.max(0,reorderTarget-product.stock)}</strong></div>)}</div> : <p className="mt-3 text-xs text-[var(--rz-muted)]">No live inventory records are below the configured threshold. Stock values without a live source are excluded from restock alerts.</p>}<Button className="mt-4" disabled={!low.length||Boolean(busy)} onClick={()=>void submit("reorder",`Prepare a restock proposal for low-stock products. Target is the configured reorder level of ${reorderTarget} units (low-stock alert threshold: ${lowStockThreshold}). Products: ${low.map(product=>`${product.id} (${product.name}): current ${product.stock}, proposed quantity ${Math.max(0,reorderTarget-product.stock)}`).join("; ")}. Submit for human approval; do not write inventory directly.`)}>{busy==="reorder"?"Submitting…":"Prepare restock proposal"}</Button></Card>
      <Card className={panel}><h3 className="font-semibold">Catalog health auditor</h3><div className="mt-3 grid grid-cols-3 gap-2">{[["Products with fewer than 3 recorded specs",missingSpecs.length],["Category fallback images",fallbackImages.length],["Missing cost values",products.filter(product=>!Number.isInteger(product.costCents)||product.costCents<0).length]].map(([label,value])=><div key={label} className="rounded-lg bg-[var(--rz-bg)] p-3"><p className="text-[10px] text-[var(--rz-muted)]">{label}</p><p className="mt-1 text-xl font-semibold">{value}</p></div>)}</div><p className="mt-3 text-xs text-[var(--rz-muted)]">Checks use available product fields only; fallback images may be intentional until reviewed photography is downloaded.</p><Button className="mt-4" disabled={Boolean(busy)} onClick={()=>void submit("catalog-audit",`Audit catalog completeness. Products with fewer than 3 spec fields: ${missingSpecs.map(item=>item.id).join(", ")||"none"}. Products using category fallback images: ${fallbackImages.map(item=>item.id).join(", ")||"none"}. Return evidence and suggested catalog corrections; do not modify product data.`)}>{busy==="catalog-audit"?"Submitting…":"Review catalog health"}</Button></Card>
      <Card className={panel}><h3 className="font-semibold">Review summarizer</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Illustrative feedback records only; not verified customer feedback.</p><div className="mt-3 grid grid-cols-3 gap-2">{[["Review records",reviewCounts.total],["4–5 star",reviewCounts.positive],["1–2 star",reviewCounts.critical]].map(([label,value])=><div key={label} className="rounded-lg bg-[var(--rz-bg)] p-3"><p className="text-[10px] text-[var(--rz-muted)]">{label}</p><p className="mt-1 text-xl font-semibold">{value}</p></div>)}</div><p className="mt-3 text-xs text-[var(--rz-muted)]">Common illustrative themes: call comfort, value, desk fit and device compatibility.</p><Button className="mt-4" disabled={Boolean(busy)} onClick={()=>void submit("review-summary",`Summarize the seeded synthetic review themes for internal demonstration only. Sample review IDs: ${seedReviews.map(review=>review.id).join(", ")}. Clearly label the evidence synthetic and do not represent it as verified customer sentiment.`)}>{busy==="review-summary"?"Submitting…":"Prepare review summary"}</Button></Card>
      <Card className={panel}><h3 className="font-semibold">Bundle miner</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Uses explicit catalog complementary relationships, not purchase history or co-purchase claims.</p>{pairCounts.length ? <div className="mt-3 space-y-2">{pairCounts.map(pair=><div key={`${pair.a.id}-${pair.b.id}`} className="rounded-lg bg-[var(--rz-bg)] p-2 text-xs">{pair.a.name} + {pair.b.name}</div>)}</div> : <EmptyState title="No complementary pairs" description="No explicit complementary relations are recorded."/>}<Button className="mt-4" disabled={!pairCounts.length||Boolean(busy)} onClick={()=>void submit("bundle-miner",`Review these catalog-linked complementary product pairs for possible bundle proposals: ${pairCounts.map(pair=>`${pair.a.id}+${pair.b.id}`).join(", ")}. Check stock, compatibility and server margin rules. Do not claim these are best-selling combinations.`)}>{busy==="bundle-miner"?"Submitting…":"Review bundle opportunities"}</Button></Card>
      <Card className={panel}><h3 className="font-semibold">Pricing suggestions</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Products below the current minimum gross-margin rule in non-synthetic catalog records: {belowMargin.length}. No price is changed here.</p>{belowMargin.length ? <div className="mt-3 max-h-40 space-y-2 overflow-auto">{belowMargin.slice(0,6).map(item=><div key={item.product.id} className="flex justify-between gap-3 rounded-lg bg-[var(--rz-bg)] p-2 text-xs"><span>{item.product.name}</span><strong>{item.margin.toFixed(1)}%</strong></div>)}</div> : <p className="mt-3 text-xs text-[var(--rz-muted)]">No live catalog economics are available for pricing recommendations; sample records are excluded.</p>}<Button className="mt-4" disabled={!belowMargin.length||Boolean(busy)} onClick={()=>void submit("pricing",`Review pricing for products below the current ${rules.minMarginPct}% minimum margin. IDs and current margins: ${belowMargin.map(item=>`${item.product.id}:${item.margin.toFixed(2)}%`).join(", ")}. Suggest changes only; server policy and human approval must validate any price update.`)}>{busy==="pricing"?"Submitting…":"Prepare pricing review"}</Button></Card>
    </div>
    {notice&&<p role="status" className="rounded-lg bg-[var(--rz-green-soft)] p-3 text-sm text-[var(--rz-green)]">{notice}</p>}{error&&<p role="alert" className="rounded-lg bg-[var(--rz-danger-soft)] p-3 text-sm text-[var(--rz-danger)]">{error}</p>}
  </section>
}
