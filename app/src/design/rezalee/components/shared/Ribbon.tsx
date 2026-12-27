import { createContext, useContext } from "react"
import type { Offer } from "../../../../core/offers"

export const OffersContext = createContext<Offer[]>([])

/** Diagonal corner label. Gold below 15%, red from 15%. The discount needs the whole pack, so the label says so. */
export function Ribbon({ pct }: { pct: number }) {
  const color = pct >= 15 ? "bg-gradient-to-r from-red-700 to-red-500 text-white" : "bg-gradient-to-r from-amber-500 to-yellow-300 text-black"
  return <span className={`pointer-events-none absolute -left-10 top-4 z-10 w-36 -rotate-45 py-1 text-center text-[11px] font-bold uppercase tracking-wide shadow-md ${color}`}>Pack −{pct}%</span>
}

export function ProductRibbon({ id }: { id: string }) {
  const pct = Math.max(0, ...useContext(OffersContext).filter(o => o.items.some(i => i.productId === id)).map(o => o.discountPct))
  return pct > 0 ? <Ribbon pct={pct} /> : null
}
