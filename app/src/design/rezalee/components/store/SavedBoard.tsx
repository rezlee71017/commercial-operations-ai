import { useEffect } from "react"
import type { MerchantProduct } from "../../types"
import { money } from "../../data/api"
import { productFallback } from "../../data/productImages"
import { usePersistedState } from "../../hooks/usePersistedState"
import { Photo } from "../shared/UI"
import { isSavedSetups, type SavedSetup } from "../../data/saved"

const isPrices = (v: unknown): v is Record<string, number> => !!v && typeof v === "object" && Object.values(v).every(n => typeof n === "number")
const btn = "min-h-9 rounded-lg border border-[var(--rz-border)] px-2 text-xs disabled:opacity-40"

/** Things kept for later: products (with price movement) and whole setups. */
export function SavedBoard({ products, ids, onRemove, onAdd, onAddSetup, onCompare, onPlan }: {
  products: MerchantProduct[]
  ids: string[]
  onRemove: (id: string) => void
  onAdd: (id: string) => void
  onAddSetup: (setup: SavedSetup) => void
  onCompare: (ids: string[]) => void
  onPlan?: (id: string) => void
}) {
  const saved = ids.flatMap(id => products.find(p => p.id === id) ?? [])
  const [seen, setSeen, ready] = usePersistedState<Record<string, number>>("savedPrices", {}, isPrices)
  const [setups, setSetups] = usePersistedState<SavedSetup[]>("savedSetups", [], isSavedSetups)
  const missing = saved.filter(p => seen[p.id] === undefined).map(p => p.id).join()
  useEffect(() => {
    if (ready && missing) setSeen(current => ({ ...Object.fromEntries(missing.split(",").map(id => [id, products.find(p => p.id === id)!.priceCents])), ...current }))
  }, [ready, missing, products, setSeen])
  const sameKind = saved.filter(p => p.kind === saved.find(x => saved.filter(y => y.kind === x.kind).length > 1)?.kind).slice(0, 4)

  return <div className="space-y-5">
    <section>
      <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">Products · {saved.length}</h3>{sameKind.length > 1 && <button type="button" className={btn} onClick={() => onCompare(sameKind.map(p => p.id))}>Compare saved {sameKind[0].kind.toLowerCase()}</button>}</div>
      {saved.length === 0 && <p className="mt-2 text-xs text-[var(--rz-muted)]">Tap the heart on a product to keep it here.</p>}
      {saved.map(p => {
        const delta = seen[p.id] === undefined ? 0 : p.priceCents - seen[p.id]
        return <div key={p.id} className="mt-2 flex flex-wrap items-center gap-3 rounded-lg border border-[var(--rz-border)] p-2"><Photo src={p.imageUrl} alt="" fallbackSrc={productFallback(p.category)} className="h-12 w-12 rounded-md" /><span className="min-w-0 flex-1 text-xs">{p.name}<span className="block text-[var(--rz-muted)]">{money(p.priceCents)} · {delta < 0 ? `${money(-delta)} cheaper since you saved it` : delta > 0 ? `${money(delta)} more since you saved it` : "price unchanged"}{!p.isSynthetic && p.stock < 1 ? " · out of stock" : ""}</span></span><button type="button" className={btn} onClick={() => onAdd(p.id)}>Add to bag</button>{onPlan && <button type="button" className={btn} onClick={() => onPlan(p.id)}>Use in plan</button>}<button type="button" className="text-xs underline" onClick={() => onRemove(p.id)}>Remove</button></div>
      })}
    </section>
    <section className="border-t border-[var(--rz-border)] pt-4">
      <h3 className="text-sm font-semibold">Setups · {setups.length}</h3>
      {setups.length === 0 && <p className="mt-2 text-xs text-[var(--rz-muted)]">Use “Save setup” in the bundle builder to keep a whole plan.</p>}
      {setups.map(s => {
        const lines = s.items.flatMap(i => { const p = products.find(x => x.id === i.productId); return p ? [{ p, qty: i.qty }] : [] })
        return <div key={s.id} className="mt-2 rounded-lg border border-[var(--rz-border)] p-3 text-xs"><div className="flex justify-between gap-2"><strong>{s.name}</strong><span>{money(lines.reduce((t, l) => t + l.p.priceCents * l.qty, 0))}</span></div><p className="mt-1 text-[var(--rz-muted)]">{lines.map(l => l.p.name).join(" · ")}</p><div className="mt-2 flex gap-2"><button type="button" className={btn} onClick={() => onAddSetup(s)}>Add all to bag</button><button type="button" className="underline" onClick={() => setSetups(current => current.filter(x => x.id !== s.id))}>Delete</button></div></div>
      })}
    </section>
  </div>
}
