import { useCallback, useEffect, useState } from "react"
import type { MerchantProduct } from "../../types"

type Row = { key: string; count: number; name?: string }
type Data = { total: number; searches: Row[]; missed: Row[]; viewed: Row[]; pairs: { a: string; b: string; count: number; confidence: number; lift: number }[]; syntheticOrders: number }

export default function DemandInsights({ products, operatorToken }: { products: MerchantProduct[]; operatorToken: string }) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState("")
  const load = useCallback(() => {
    fetch("/api/operator/demand", { headers: operatorToken ? { Authorization: `Bearer ${operatorToken}` } : {} })
      .then(async r => { if (!r.ok) throw new Error(r.status === 401 || r.status === 503 ? "Enter the operator token to see store demand." : "Demand data is unavailable."); setData(await r.json()); setError("") })
      .catch(e => setError(e.message))
  }, [operatorToken])
  useEffect(load, [load])
  const name = (id: string) => products.find(p => p.id === id)?.name ?? id
  const list = (title: string, rows: Row[]) => <div><h3 className="text-sm font-semibold">{title}</h3>{rows.length ? <ul className="mt-2 space-y-1 text-xs">{rows.map(r => <li key={r.key} className="flex justify-between gap-3"><span>{r.name ?? r.key}</span><span className="text-[var(--rz-muted)]">{r.count}</span></li>)}</ul> : <p className="mt-2 text-xs text-[var(--rz-muted)]">No events yet.</p>}</div>
  return <section aria-label="Store demand" className="my-6 rounded-2xl border border-[var(--rz-border)] p-5">
    <div className="flex justify-between gap-3"><h2 className="text-lg font-semibold">Store demand · all visitors</h2><button onClick={load} className="text-xs underline">Refresh</button></div>
    {error && <p role="alert" className="mt-2 text-xs text-[var(--rz-danger)]">{error}</p>}
    {data && <>
      <p className="mt-1 text-xs text-[var(--rz-muted)]">{data.total} recorded events (latest 5,000). Anonymous.</p>
      <div className="mt-4 grid gap-5 md:grid-cols-3">{list("Top searches and questions", data.searches)}{list("Searches with no result", data.missed)}{list("Most viewed or compared", data.viewed)}</div>
      <h3 className="mt-6 text-sm font-semibold">Bought together · bundle candidates</h3>
      <p className="text-xs text-[var(--rz-muted)]">From order history, including {data.syntheticOrders} sample orders. Create a candidate in the Bundles tab to send it for approval.</p>
      <ul className="mt-2 space-y-1 text-xs">{data.pairs.map(p => <li key={p.a + p.b}>{name(p.a)} + {name(p.b)} <span className="text-[var(--rz-muted)]">· {p.count} orders · lift {p.lift.toFixed(1)}</span></li>)}</ul>
    </>}
  </section>
}
