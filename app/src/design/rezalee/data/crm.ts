// Deterministic customer and product analysis over sample data. The customers are invented and must be shown as simulated.
import { seeded, type SampleOrder } from "./simulate"

export type Segment = "Champions" | "Loyal" | "New" | "At risk" | "Lapsed" | "Occasional"
export type CustomerRow = { id: string; segment: Segment; recencyDays: number; orders: number; spentCents: number; /** units bought per product id */ bought: Record<string, number>; history: CustomerOrder[] }
export type CustomerOrder = { at: string; totalCents: number; items: Array<{ productId: string; qty: number }> }

export const playbook: Record<Segment, { rule: string; action: string }> = {
  Champions: { rule: "Bought in the last 45 days, 8 or more orders", action: "Offer early access to new setups instead of discounts." },
  Loyal: { rule: "Bought in the last 90 days, 4 or more orders", action: "Suggest accessories that complete what they own." },
  New: { rule: "One or two orders, the latest in the last 45 days", action: "Send setup help and one compatible add-on." },
  "At risk": { rule: "4 or more orders, none for over 90 days", action: "Draft a win-back bundle within the margin rules." },
  Lapsed: { rule: "Fewer than 4 orders, none for over 180 days", action: "Leave out of paid campaigns; share restock news only." },
  Occasional: { rule: "Everyone else", action: "Show goal-based setups on their next visit." },
}

export function segmentOf(recencyDays: number, orders: number): Segment {
  if (recencyDays <= 45 && orders >= 8) return "Champions"
  if (recencyDays <= 90 && orders >= 4) return "Loyal"
  if (recencyDays <= 45 && orders <= 2) return "New"
  if (recencyDays > 90 && orders >= 4) return "At risk"
  if (recencyDays > 180) return "Lapsed"
  return "Occasional"
}

const DAY = 86_400_000

/** Gives each sample order to an invented customer who is active for only part of the history, then scores recency, frequency and spend. */
export function simulatedCustomers(orders: SampleOrder[], now: number, count = 400): CustomerRow[] {
  const rand = seeded("sample-customers")
  const people = Array.from({ length: count }, (_, i) => {
    const joined = Math.floor(rand() * 730)
    return { id: `C-${String(i + 1).padStart(3, "0")}`, from: joined, to: Math.max(0, joined - 20 - Math.floor(rand() * rand() * 700)), weight: 0.2 + rand() * rand() * 3 }
  })
  const totals = new Map<string, { last: number; orders: number; spent: number; bought: Record<string, number>; history: CustomerOrder[] }>()
  for (const order of orders) {
    const age = Math.max(0, Math.floor((now - Date.parse(order.createdAt)) / DAY))
    const active = people.filter(p => age <= p.from && age >= p.to)
    if (!active.length) continue
    let pick = rand() * active.reduce((sum, p) => sum + p.weight, 0)
    const person = active.find(p => (pick -= p.weight) <= 0) ?? active[active.length - 1]
    const row = totals.get(person.id) ?? { last: Infinity, orders: 0, spent: 0, bought: {}, history: [] }
    for (const item of order.items) row.bought[item.productId] = (row.bought[item.productId] ?? 0) + item.qty
    row.history.push({ at: order.createdAt, totalCents: order.totalCents, items: order.items })
    totals.set(person.id, { last: Math.min(row.last, age), orders: row.orders + 1, spent: row.spent + order.totalCents, bought: row.bought, history: row.history })
  }
  return [...totals].map(([id, t]) => ({ id, segment: segmentOf(t.last, t.orders), recencyDays: t.last, orders: t.orders, spentCents: t.spent, bought: t.bought, history: [...t.history].sort((a, b) => b.at.localeCompare(a.at)) }))
    .sort((a, b) => b.spentCents - a.spentCents)
}

export type ProductClass = { productId: string; revenueCents: number; units: number; klass: "A" | "B" | "C" }

/** ABC (Pareto) classes: A brings the first 80% of revenue, B the next 15%, C the rest, including products with no sales. */
export function abcClasses(productIds: string[], orders: SampleOrder[], now: number, days = 90): ProductClass[] {
  const totals = new Map(productIds.map(id => [id, { revenue: 0, units: 0 }]))
  for (const order of orders) {
    if (now - Date.parse(order.createdAt) > days * DAY) continue
    const units = order.items.reduce((sum, item) => sum + item.qty, 0)
    for (const item of order.items) {
      const row = totals.get(item.productId)
      if (row) { row.revenue += order.totalCents * item.qty / units; row.units += item.qty }
    }
  }
  const all = [...totals.values()].reduce((sum, r) => sum + r.revenue, 0)
  let running = 0
  return [...totals].sort((a, b) => b[1].revenue - a[1].revenue).map(([productId, r]) => {
    const klass = r.revenue && running < all * 0.8 ? "A" : r.revenue && running < all * 0.95 ? "B" : "C"
    running += r.revenue
    return { productId, revenueCents: Math.round(r.revenue), units: r.units, klass }
  })
}

/** Products that work with what the customer bought, are in stock and are not owned yet; most linked first. */
export function nextBestProducts<T extends { id: string; stock: number; compatibleWith?: string[] }>(row: Pick<CustomerRow, "bought">, products: T[], limit = 3): T[] {
  const owned = new Set(Object.keys(row.bought))
  const mine = products.filter(p => owned.has(p.id))
  const score = (p: T) => mine.filter(o => o.compatibleWith?.includes(p.id) || p.compatibleWith?.includes(o.id)).reduce((sum, o) => sum + row.bought[o.id], 0)
  return products.filter(p => p.stock > 0 && !owned.has(p.id)).map(p => [p, score(p)] as const).filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].id.localeCompare(b[0].id)).slice(0, limit).map(([p]) => p)
}
