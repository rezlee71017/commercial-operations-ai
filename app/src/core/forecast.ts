/**
 * Daily demand forecast per product. Three simple methods are backtested on the last 14 days of the
 * store's own history and the one with the smallest error is used. No method is assumed to be good.
 */
export type ForecastMethod = "mean7" | "mean28" | "smoothing"
export const METHOD_LABEL: Record<ForecastMethod, string> = { mean7: "average of the last 7 days", mean28: "average of the last 28 days", smoothing: "exponential smoothing" }

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0)
const predict: Record<ForecastMethod, (history: number[]) => number> = {
  mean7: h => mean(h.slice(-7)),
  mean28: h => mean(h.slice(-28)),
  smoothing: h => h.reduce((level, x) => level + 0.15 * (x - level), mean(h.slice(0, 7))),
}

export type Forecast = { method: ForecastMethod; maeByMethod: Record<ForecastMethod, number>; testDays: number; dailyUnits: Map<string, number> }

/** series: units sold per day for each product, oldest first, all the same length. */
export function forecastDemand(series: Map<string, number[]>, testDays = 14): Forecast {
  const methods = Object.keys(predict) as ForecastMethod[]
  const maeByMethod = Object.fromEntries(methods.map(method => {
    const errors: number[] = []
    for (const days of series.values()) for (let i = Math.max(7, days.length - testDays); i < days.length; i++) errors.push(Math.abs(days[i] - predict[method](days.slice(0, i))))
    return [method, mean(errors)]
  })) as Record<ForecastMethod, number>
  // On a tie the longer average wins: it reacts less to a single order.
  const method = (["mean28", "smoothing", "mean7"] as const).reduce((best, m) => (maeByMethod[m] < maeByMethod[best] ? m : best), "mean28" as ForecastMethod)
  return { method, maeByMethod, testDays, dailyUnits: new Map([...series].map(([id, days]) => [id, predict[method](days)])) }
}
