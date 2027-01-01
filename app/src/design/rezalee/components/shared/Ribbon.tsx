import { createContext, useContext } from "react"
import type { Offer } from "../../../../core/offers"

export const OffersContext = createContext<Offer[]>([])

/** Bigger discounts get a bigger, brighter ribbon. No ribbon without a real discount. */
export function ribbonTier(pct: number): "none" | "small" | "medium" | "large" {
  return !Number.isFinite(pct) || pct < 1 ? "none" : pct < 15 ? "small" : pct < 30 ? "medium" : "large"
}

// Gold text on dark reds keeps at least 4.5:1 contrast.
const style = {
  small: "top-3 -left-11 py-0.5 text-[10px] bg-red-800 text-yellow-200",
  medium: "top-4 -left-10 py-1 text-xs bg-red-700 text-yellow-200 shadow-md",
  large: "top-5 -left-9 py-1.5 text-sm bg-gradient-to-r from-red-800 via-red-700 to-red-800 text-yellow-300 border-y border-yellow-300 shadow-lg",
}

/** Upper-left diagonal ribbon. The parent needs `relative overflow-hidden`. A pack discount needs the whole pack, so the label says so. */
export function Ribbon({ pct, label = "Pack" }: { pct: number; label?: "Pack" | "Sale" }) {
  const tier = ribbonTier(pct)
  if (tier === "none") return null
  const shown = Math.floor(pct)
  return <span role="img" aria-label={`${label === "Pack" ? "Pack discount" : "Sale"}: ${shown}% off`} className={`pointer-events-none absolute z-10 w-36 -rotate-45 text-center font-bold uppercase tracking-wide ${style[tier]}`}>{label === "Pack" ? "Pack " : ""}−{shown}%</span>
}

export function ProductRibbon({ id }: { id: string }) {
  const best = useContext(OffersContext).filter(o => o.items.some(i => i.productId === id)).sort((a, b) => b.discountPct - a.discountPct)[0]
  return best ? <Ribbon pct={best.discountPct} label={best.repeat ? "Sale" : "Pack"} /> : null
}

/** The listed price, struck through with the sale price when a single-item sale is running. Pack prices need the whole pack. */
export function SalePrice({ id, priceCents, format }: { id: string; priceCents: number; format: (cents: number) => string }) {
  const sale = useContext(OffersContext).filter(o => o.repeat && o.items.some(i => i.productId === id)).sort((a, b) => b.discountPct - a.discountPct)[0]
  if (!sale) return <>{format(priceCents)}</>
  const now = priceCents - Math.round((priceCents * sale.discountPct) / 100)
  return <span><s className="mr-1 text-xs font-normal opacity-60">{format(priceCents)}</s>{format(now)}</span>
}
