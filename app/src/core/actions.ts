/** What the seller should look at next, from stock, sales history and the store rules. No language model. */
import { forecastDemand, METHOD_LABEL, type ForecastMethod } from "./forecast"
import type { Product, Rules } from "./types"

export type SaleLine = { productId: string; qty: number; at: Date; synthetic: boolean }
export type Action = {
  id: string
  kind: "restock" | "clearance"
  productId: string
  title: string
  evidence: string
  effect: string
  qty?: number
  discountPct?: number
}
export type ActionReport = {
  actions: Action[]
  dataThrough: string | null
  syntheticShare: number
  method: ForecastMethod | null
  methodLabel: string | null
  meanError: number | null
}

const DAY = 86_400_000
const HISTORY_DAYS = 60

/** Highest whole discount on one product that keeps the seller's margin and cap. */
export function maxAllowedDiscount(product: Pick<Product, "priceCents" | "costCents">, rules: Rules): number {
  for (let pct = Math.floor(Math.min(rules.maxDiscountPct, 90)); pct > 0; pct--) {
    const price = Math.round((product.priceCents * (100 - pct)) / 100)
    if (price > 0 && ((price - product.costCents) / price) * 100 >= rules.minMarginPct) return pct
  }
  return 0
}

export function buildActions(catalog: Product[], sales: SaleLine[], rules: Rules, skip: Set<string> = new Set()): ActionReport {
  if (!sales.length) return { actions: [], dataThrough: null, syntheticShare: 0, method: null, methodLabel: null, meanError: null }
  // Count days back from the newest order, so an old demo database still has a "recent" period.
  const day = (at: Date) => Math.floor(at.getTime() / DAY)
  const end = Math.max(...sales.map(s => day(s.at)))
  const length = Math.min(HISTORY_DAYS, end - Math.min(...sales.map(s => day(s.at))) + 1)
  const series = new Map(catalog.map(p => [p.id, new Array<number>(length).fill(0)]))
  for (const line of sales) {
    const index = length - 1 - (end - day(line.at))
    if (index >= 0) series.get(line.productId)?.splice(index, 1, series.get(line.productId)![index] + line.qty)
  }
  const forecast = forecastDemand(series)
  const sold30 = (id: string) => series.get(id)!.slice(-30).reduce((a, b) => a + b, 0)

  const restock = catalog.flatMap(p => {
    const rate = forecast.dailyUnits.get(p.id) ?? 0
    const sold = sold30(p.id)
    const cover = rate > 0 ? p.stock / rate : Infinity
    // Running out within two weeks, or nearly empty and still selling. One old sale is not a reason to buy more.
    if (!sold || (cover >= 14 && !(p.stock <= 3 && sold >= 2))) return []
    const qty = Math.min(999 - p.stock, Math.max(Math.ceil(rate * 30), sold, 5) - p.stock)
    if (qty <= 0) return []
    const left = cover <= 60 ? `, about ${Math.floor(cover)} days left` : ""
    return [{ cover, action: { id: `restock:${p.id}`, kind: "restock" as const, productId: p.id, title: `Restock ${p.name}`, evidence: `${p.stock} in stock, ${sold} sold in the last 30 days${left}.`, effect: `Approving records ${qty} more units in stock. No supplier is contacted.`, qty } }]
  }).sort((a, b) => a.cover - b.cover || a.action.id.localeCompare(b.action.id))

  const clearance = catalog.flatMap(p => {
    const sold = sold30(p.id)
    const pct = Math.min(15, maxAllowedDiscount(p, rules))
    if (p.stock < 15 || sold > 1 || pct < 5) return []
    return [{ tied: p.stock * p.costCents, action: { id: `clearance:${p.id}`, kind: "clearance" as const, productId: p.id, title: `Move ${p.name}`, evidence: `${p.stock} in stock and ${sold} sold in the last 30 days.`, effect: `Approving starts a ${pct}% promotion for 14 days. It stays within the margin rule.`, discountPct: pct } }]
  }).sort((a, b) => b.tied - a.tied || a.action.id.localeCompare(b.action.id))

  const open = <T extends { action: Action }>(list: T[]) => list.map(x => x.action).filter(a => !skip.has(a.id)).slice(0, 5)
  return {
    actions: [...open(restock), ...open(clearance)],
    dataThrough: new Date(end * DAY).toISOString().slice(0, 10),
    syntheticShare: sales.filter(s => s.synthetic).length / sales.length,
    method: forecast.method,
    methodLabel: METHOD_LABEL[forecast.method],
    meanError: Math.round(forecast.maeByMethod[forecast.method] * 1000) / 1000,
  }
}
