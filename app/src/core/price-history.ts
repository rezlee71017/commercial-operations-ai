/**
 * Sample price history for the demo store. No real price records exist yet, so the series is generated
 * from the product id: the same product always gets the same series, and it ends at today's listed price.
 * It is never used for price alerts or totals.
 */
export type PricePoint = { daysAgo: number; priceCents: number }
export type PriceHistory = { isSynthetic: true; points: PricePoint[]; lowCents: number; highCents: number }

export const SAMPLE_HISTORY_NOTE = "Sample history generated for this demo. These are not real past prices."

function seeded(id: string) {
  let state = 2166136261
  for (const char of id) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
}

export function priceHistory(id: string, currentCents: number, weeks = 12): PriceHistory {
  const next = seeded(id)
  const points: PricePoint[] = []
  for (let week = weeks; week > 0; week--) {
    // Between 4% below and 12% above today, in whole dollars.
    const priceCents = Math.max(100, Math.round((currentCents * (0.96 + next() * 0.16)) / 100) * 100)
    points.push({ daysAgo: week * 7, priceCents })
  }
  points.push({ daysAgo: 0, priceCents: currentCents })
  const prices = points.map(p => p.priceCents)
  return { isSynthetic: true, points, lowCents: Math.min(...prices), highCents: Math.max(...prices) }
}
