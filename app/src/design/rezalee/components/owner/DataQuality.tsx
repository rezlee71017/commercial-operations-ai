import { useMemo, useState } from "react"
import { money } from "../../data/api"
import { dataQuality } from "../../data/data-quality"
import type { MerchantProduct, Rules } from "../../types"
import { Card, EmptyState } from "../shared/UI"

export default function DataQuality({ products, rules }: { products: MerchantProduct[]; rules: Rules }) {
  const checks = useMemo(() => dataQuality(products, rules), [products, rules])
  const [open, setOpen] = useState("image")
  const current = checks.find(c => c.id === open) ?? checks[0]
  const list = current.productIds.map(id => products.find(p => p.id === id)!)
  return <section className="space-y-5">
    <div><h2 className="text-xl font-semibold">Data quality</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">Gaps in the {products.length} catalog records, counted from the records themselves.</p></div>
    <div role="group" aria-label="Quality checks" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{checks.map(c => <button key={c.id} type="button" aria-pressed={c.id === current.id} onClick={() => setOpen(c.id)} className="rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 text-left aria-pressed:border-[var(--rz-orange)]"><span className="block text-2xl font-semibold tabular-nums">{c.productIds.length}</span><span className="text-xs">{c.label}</span></button>)}</div>
    <Card className="p-5"><p className="text-sm text-[var(--rz-muted)]">{current.why}</p>
      {list.length ? <ul className="mt-3 max-h-[28rem] overflow-auto">{list.map(p => <li key={p.id} className="flex justify-between gap-3 border-t border-[var(--rz-border)] py-2 text-sm"><span>{p.name}<span className="ml-2 text-xs text-[var(--rz-muted)]">{p.category}</span></span><span className="tabular-nums">{money(p.priceCents)}</span></li>)}</ul> : <EmptyState title="Nothing missing" description="Every product passes this check." />}
    </Card>
  </section>
}
