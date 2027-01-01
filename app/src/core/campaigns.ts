/** Segment campaigns: what to offer a customer segment, and what happened while an offer ran. */
import { maxAllowedDiscount } from "./actions"
import type { Product, Rules } from "./types"

export type Candidate = { productId: string; buyers: number; reason: string }

/** Products for a segment: what its members bought, then accessories that fit it. Only discounts the rules allow. */
export function segmentCandidates(members: Array<{ bought: Record<string, number> }>, catalog: Product[], rules: Rules, discountPct: number, limit = 5): Candidate[] {
  const buyers = new Map<string, number>()
  for (const member of members) for (const id of Object.keys(member.bought)) buyers.set(id, (buyers.get(id) ?? 0) + 1)
  return catalog.flatMap(p => {
    if (p.stock <= 0 || discountPct > maxAllowedDiscount(p, rules)) return []
    const own = buyers.get(p.id) ?? 0
    const fits = Math.max(0, ...(p.compatibleWith ?? []).map(id => buyers.get(id) ?? 0))
    if (!own && !fits) return []
    return [{ productId: p.id, buyers: own || fits, reason: own ? `${own} of ${members.length} in this segment bought it` : `Fits a product that ${fits} of ${members.length} bought` }]
  }).sort((a, b) => b.buyers - a.buyers || a.productId.localeCompare(b.productId)).slice(0, limit)
}

export type CampaignResult = { id: string; days: number; units: number; unitsBefore: number; orders: number; ordersBefore: number }

const DAY = 86_400_000

/** Units sold while each approved promotion ran, next to the same length of time before it. Not proof of cause. */
export function promotionResults(promotions: Array<{ id: string; productIds: string[]; status: string; startsAt: Date; endsAt: Date }>, sales: Array<{ orderId: string; productId: string; qty: number; at: Date }>, now: Date): CampaignResult[] {
  return promotions.filter(p => p.status === "approved" && p.startsAt <= now).map(p => {
    const from = p.startsAt.getTime()
    const to = Math.min(p.endsAt.getTime(), now.getTime())
    const ids = new Set(p.productIds)
    const measure = (a: number, b: number) => {
      const lines = sales.filter(s => ids.has(s.productId) && s.at.getTime() >= a && s.at.getTime() < b)
      return { units: lines.reduce((sum, l) => sum + l.qty, 0), orders: new Set(lines.map(l => l.orderId)).size }
    }
    const during = measure(from, to + 1)
    const before = measure(from - (to - from), from)
    return { id: p.id, days: Math.max(1, Math.ceil((to - from) / DAY)), units: during.units, unitsBefore: before.units, orders: during.orders, ordersBefore: before.orders }
  })
}
