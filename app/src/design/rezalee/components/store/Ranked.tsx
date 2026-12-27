"use client"

import { useStats, type Stat } from "../shared/Community"
import type { PublicProduct } from "../../types"

/** Best sellers come from recorded orders; top rated from reviews, adjusted for review count. */
export function Ranked<P extends PublicProduct>({ products, card }: { products: P[]; card: (p: P) => React.ReactNode }) {
  const stats = useStats()
  const byId = new Map(products.map(p => [p.id, p]))
  const row = (title: string, note: string, rank: (s: Stat) => number) => {
    const list = [...stats].sort((a, b) => rank(b) - rank(a)).flatMap(s => byId.get(s.id) ?? []).slice(0, 4)
    return list.length > 0 && <section className="pb-9"><h2 className="font-display text-2xl font-medium tracking-tight">{title}</h2><p className="mb-4 text-xs text-[var(--rz-muted)]">{note}</p><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{list.map(card)}</div></section>
  }
  return <>{row("Best sellers", "By units in recorded demo orders", s => s.units)}{row("Top rated", "Includes sample reviews", s => s.score)}</>
}
