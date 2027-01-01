/** Stock outlook from the store's own order lines. Every number has a plain formula, shown to the seller. */
import { forecastDemand, METHOD_LABEL, type ForecastMethod } from "./forecast"

export type OutlookSale = { productId: string; qty: number; at: Date }
export type OutlookProduct = { id: string; name: string; stock: number }

export const HISTORY_DAYS = 90
export const LEAD_DAYS = 14
export const SAFETY_DAYS = 7
const DAY = 86_400_000

export function stockOutlook(products: OutlookProduct[], sales: OutlookSale[], now: Date = new Date()) {
  // The window ends on the newest order, so an older demo database still has a "recent" period.
  const end = sales.length ? Math.max(...sales.map(s => Math.floor(s.at.getTime() / DAY))) : Math.floor(now.getTime() / DAY)
  const series = new Map(products.map(p => [p.id, new Array<number>(HISTORY_DAYS).fill(0)]))
  for (const sale of sales) {
    const index = HISTORY_DAYS - 1 - (end - Math.floor(sale.at.getTime() / DAY))
    const days = series.get(sale.productId)
    if (days && index >= 0 && index < HISTORY_DAYS) days[index] += sale.qty
  }
  const forecast = forecastDemand(series)
  // Baseline every method has to beat: "tomorrow equals today".
  let error = 0, count = 0
  for (const days of series.values()) for (let i = HISTORY_DAYS - forecast.testDays; i < days.length; i++) { error += Math.abs(days[i] - days[i - 1]); count++ }

  const rows = products.map(p => {
    const daily = forecast.dailyUnits.get(p.id) ?? 0
    const daysLeft = p.stock <= 0 ? 0 : daily > 0 ? Math.floor(p.stock / daily) : null
    const reorderQty = Math.max(0, Math.ceil(daily * (LEAD_DAYS + SAFETY_DAYS) - p.stock))
    const sold30 = series.get(p.id)!.slice(-30).reduce((a, b) => a + b, 0)
    return { productId: p.id, name: p.name, stock: p.stock, sold30, dailyUnits: Math.round(daily * 100) / 100, daysLeft, reorderQty }
  }).sort((a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) || b.sold30 - a.sold30 || a.productId.localeCompare(b.productId))

  const methods = (Object.keys(forecast.maeByMethod) as ForecastMethod[]).map(id => ({ id, label: METHOD_LABEL[id], error: forecast.maeByMethod[id], chosen: id === forecast.method }))
  return { rows, methods, naiveError: count ? error / count : 0, testDays: forecast.testDays, dataThrough: sales.length ? new Date(end * DAY).toISOString().slice(0, 10) : null }
}
export type StockOutlook = ReturnType<typeof stockOutlook>
