"use client"

import { useMemo } from "react"
import type { MerchantProduct, Rules } from "../../types"
import { Card, EmptyState } from "../shared/UI"
import { seedReviews } from "../../data/sample-feedback"

export default function SellerAIHelpers({ products, rules }: { products: MerchantProduct[]; rules: Rules }) {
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
  const panel = "min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5"
  return <section className="mt-6 space-y-4">
    <div><h2 className="text-xl font-semibold">Catalog checks</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">Rule-based facts from the current catalog. Stock and discount suggestions are under Today’s actions on the Overview.</p></div>
    <div className="grid gap-4 xl:grid-cols-2">
      <Card className={panel}><h3 className="font-semibold">Catalog health auditor</h3><div className="mt-3 grid grid-cols-3 gap-2">{[["Products with fewer than 3 recorded specs",missingSpecs.length],["Category fallback images",fallbackImages.length],["Missing cost values",products.filter(product=>!Number.isInteger(product.costCents)||product.costCents<0).length]].map(([label,value])=><div key={label} className="rounded-lg bg-[var(--rz-bg)] p-3"><p className="text-[10px] text-[var(--rz-muted)]">{label}</p><p className="mt-1 text-xl font-semibold">{value}</p></div>)}</div><p className="mt-3 text-xs text-[var(--rz-muted)]">Checks use available product fields only; fallback images may be intentional until reviewed photography is downloaded.</p></Card>
      <Card className={panel}><h3 className="font-semibold">Review summarizer</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Illustrative feedback records only; not verified customer feedback.</p><div className="mt-3 grid grid-cols-3 gap-2">{[["Review records",reviewCounts.total],["4–5 star",reviewCounts.positive],["1–2 star",reviewCounts.critical]].map(([label,value])=><div key={label} className="rounded-lg bg-[var(--rz-bg)] p-3"><p className="text-[10px] text-[var(--rz-muted)]">{label}</p><p className="mt-1 text-xl font-semibold">{value}</p></div>)}</div><p className="mt-3 text-xs text-[var(--rz-muted)]">Common illustrative themes: call comfort, value, desk fit and device compatibility.</p></Card>
      <Card className={panel}><h3 className="font-semibold">Bundle miner</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Uses explicit catalog complementary relationships, not purchase history or co-purchase claims.</p>{pairCounts.length ? <div className="mt-3 space-y-2">{pairCounts.map(pair=><div key={`${pair.a.id}-${pair.b.id}`} className="rounded-lg bg-[var(--rz-bg)] p-2 text-xs">{pair.a.name} + {pair.b.name}</div>)}</div> : <EmptyState title="No complementary pairs" description="No explicit complementary relations are recorded."/>}</Card>
      <Card className={panel}><h3 className="font-semibold">Pricing suggestions</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Products below the current minimum gross-margin rule in non-synthetic catalog records: {belowMargin.length}. No price is changed here.</p>{belowMargin.length ? <div className="mt-3 max-h-40 space-y-2 overflow-auto">{belowMargin.slice(0,6).map(item=><div key={item.product.id} className="flex justify-between gap-3 rounded-lg bg-[var(--rz-bg)] p-2 text-xs"><span>{item.product.name}</span><strong>{item.margin.toFixed(1)}%</strong></div>)}</div> : <p className="mt-3 text-xs text-[var(--rz-muted)]">No live catalog economics are available for pricing recommendations; sample records are excluded.</p>}</Card>
    </div>
  </section>
}
