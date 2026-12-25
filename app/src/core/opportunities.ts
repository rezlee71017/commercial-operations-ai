/** Turns what shoppers asked for into offers a seller can approve. Plain statistics, no model. */
import { evaluateProposal } from "./policy"
import type { Product, Rules } from "./types"

export type MissionSignal = {
  sessionId: string
  synthetic: boolean
  scenario: string
  budgetCents?: number
  /** slots the shopper wanted, with the product the planner or the shopper picked */
  picks: Array<{ slot: string; productId: string }>
  gaps: Array<{ slot: string; reason: "budget" | "stock" }>
}
export type SlotInfo = { id: string; label: string; productIds: string[] }

export type Opportunity = {
  id: string
  kind: "bundle" | "budget_gap" | "restock"
  title: string
  evidence: string
  shoppers: number
  items: Array<{ productId: string; qty: number }>
  discountPct: number
  maxDiscountPct: number
  subtotalCents: number
  totalCents: number
  marginPct: number
}

export const offerId = (items: Array<{ productId: string; qty: number }>) => `offer_${items.map(i => `${i.productId}x${i.qty}`).sort().join("_")}`.slice(0, 120)

/** Highest whole discount (up to the seller cap) that still passes the margin rule. */
export function bestDiscount(items: Array<{ productId: string; qty: number }>, catalog: Product[], rules: Rules, cap: number) {
  for (let pct = Math.floor(Math.min(cap, rules.maxDiscountPct)); pct >= 0; pct--) {
    const evaluation = evaluateProposal({ items, discountPct: pct }, catalog, rules)
    // Compatibility is advice for shopper baskets (see customer-quote); it does not block an offer.
    if (evaluation.results.every(r => r.passed || r.rule === "compatibility")) return { pct, evaluation }
  }
  return null
}

export function findOpportunities(signals: MissionSignal[], slots: SlotInfo[], catalog: Product[], rules: Rules, decided: Set<string> = new Set()): Opportunity[] {
  // One visitor counts once: their latest plan.
  const latest = [...new Map(signals.map(s => [s.sessionId, s])).values()]
  const byId = new Map(catalog.map(p => [p.id, p]))
  const info = new Map(slots.map(s => [s.id, s]))
  const stocked = (slot: string) => (info.get(slot)?.productIds ?? []).map(id => byId.get(id)).filter((p): p is Product => !!p && p.stock > 0).sort((a, b) => a.priceCents - b.priceCents || a.id.localeCompare(b.id))
  const wantedSlots = (s: MissionSignal) => [...new Set([...s.picks.map(p => p.slot), ...s.gaps.map(g => g.slot)])].sort()

  const favourite = (slot: string) => {
    const counts = new Map<string, number>()
    for (const s of latest) for (const p of s.picks) if (p.slot === slot && (byId.get(p.productId)?.stock ?? 0) > 0) counts.set(p.productId, (counts.get(p.productId) ?? 0) + 1)
    const top = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0]
    const list = stocked(slot)
    return top ? byId.get(top) : list[Math.floor((list.length - 1) / 2)]
  }

  const out: Opportunity[] = []
  const add = (kind: Opportunity["kind"], products: Array<Product | undefined>, cap: number, shoppers: number, title: string, evidence: string) => {
    if (products.some(p => !p)) return
    const items = products.map(p => ({ productId: p!.id, qty: 1 }))
    const id = offerId(items)
    if (decided.has(id) || out.some(o => o.id === id)) return
    const best = bestDiscount(items, catalog, rules, cap)
    if (!best || best.pct < 1) return
    const max = bestDiscount(items, catalog, rules, rules.maxDiscountPct)!.pct
    out.push({ id, kind, title, evidence, shoppers, items, discountPct: best.pct, maxDiscountPct: max, subtotalCents: best.evaluation.subtotalCents, totalCents: best.evaluation.totalCents, marginPct: best.evaluation.marginPct })
  }
  const label = (slot: string) => info.get(slot)?.label ?? slot

  // Items that did not fit a budget: discount the cheapest one together with its most common companion.
  const gapCount = new Map<string, number>()
  for (const s of latest) for (const g of s.gaps) if (g.reason === "budget") gapCount.set(g.slot, (gapCount.get(g.slot) ?? 0) + 1)
  for (const [slot, count] of [...gapCount].sort((a, b) => b[1] - a[1]).slice(0, 3)) {
    const companions = new Map<string, number>()
    for (const s of latest) if (s.gaps.some(g => g.slot === slot)) for (const p of s.picks) if (p.slot !== slot) companions.set(p.slot, (companions.get(p.slot) ?? 0) + 1)
    const partner = [...companions].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0]
    if (!partner) continue
    add("budget_gap", [stocked(slot)[0], favourite(partner)], 15, count, `Make the ${label(slot).toLowerCase()} affordable`, `${count} shopper${count > 1 ? "s" : ""} wanted a ${label(slot).toLowerCase()} that did not fit their budget.`)
  }

  // Slots requested together.
  const pairs = new Map<string, number>()
  for (const s of latest) {
    const wanted = wantedSlots(s)
    for (let i = 0; i < wanted.length; i++) for (let j = i + 1; j < wanted.length; j++) pairs.set(`${wanted[i]}|${wanted[j]}`, (pairs.get(`${wanted[i]}|${wanted[j]}`) ?? 0) + 1)
  }
  for (const [key, count] of [...pairs].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 4)) {
    const [a, b] = key.split("|")
    add("bundle", [favourite(a), favourite(b)], 8, count, `${label(a)} and ${label(b).toLowerCase()} together`, `${count} of ${latest.length} shoppers planned both.`)
  }

  // Requested but nothing in stock: no offer can fix this.
  const empty = new Map<string, number>()
  for (const s of latest) for (const g of s.gaps) if (g.reason === "stock") empty.set(g.slot, (empty.get(g.slot) ?? 0) + 1)
  for (const [slot, count] of empty) out.push({ id: `restock_${slot}`, kind: "restock", title: `Restock: ${label(slot).toLowerCase()}`, evidence: `${count} shopper${count > 1 ? "s" : ""} asked and nothing was in stock.`, shoppers: count, items: [], discountPct: 0, maxDiscountPct: 0, subtotalCents: 0, totalCents: 0, marginPct: 0 })
  return out
}
