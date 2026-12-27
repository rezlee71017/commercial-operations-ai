import type { MerchantProduct } from "../types"
import { checkFit } from "./compatibility"
import { isAvailable, normalize, productsInSlot, slotById, slotOfKind } from "./taxonomy"

/** A shopping mission: one goal shared by the store, product pages, bundles and the assistant. */
export type Style = "saver" | "balanced" | "premium"
export type Mission = {
  goal: string
  scenario: string
  budgetCents?: number
  style: Style
  needs: Array<{ slot: string; qty: number; optional: boolean }>
  owned: string[]
  picks: Record<string, string>
}

export type PlanLine = { slot: string; label: string; qty: number; optional: boolean; product: MerchantProduct; reason: string; alternatives: MerchantProduct[] }
export type Plan = { lines: PlanLine[]; totalCents: number; missing: Array<{ slot: string; label: string; reason: string }>; overByCents: number }

export const SCENARIOS: Array<{ id: string; title: string; match: RegExp; core: string[]; extras: string[] }> = [
  { id: "kitchen", title: "Connected kitchen", match: /kitchen|cooking|breakfast/, core: ["coffee-maker", "air-fryer"], extras: ["smart-hub", "smart-plug"] },
  { id: "cleanhome", title: "Clean home", match: /clean(ing)? (home|air|house)|allerg|dust|fresh air/, core: ["robot-vacuum"], extras: ["smart-hub", "smart-plug", "sensor"] },
  { id: "calls", title: "Video call setup", match: /video ?calls?|meetings?|zoom|remote interviews?/, core: ["webcam", "headphones"], extras: ["lighting", "microphone", "laptop-stand"] },
  { id: "gaming", title: "Gaming desk", match: /gaming|games?\b/, core: ["monitor", "keyboard", "mouse", "headphones"], extras: ["controller", "mouse-pad", "chair", "speaker", "monitor-arm"] },
  { id: "creator", title: "Creator kit", match: /creator|youtube|streaming|podcast|vlog|recording|content/, core: ["microphone", "lighting", "tripod"], extras: ["webcam", "headphones", "storage"] },
  { id: "desk", title: "Desk setup", match: /desk|home ?office|work ?station|work setup|workspace|office setup|study|work from home/, core: ["monitor", "keyboard", "mouse"], extras: ["dock", "laptop-stand", "webcam", "headphones"] },
  { id: "travel", title: "Travel kit", match: /travel|trip|flight|vacation|commut/, core: ["power-bank", "travel-adapter", "headphones"], extras: ["organizer", "cable"] },
  { id: "security", title: "Home security", match: /security|surveillance|protect my home|home safety/, core: ["security-camera", "sensor"], extras: ["smart-plug", "smart-light"] },
  { id: "car", title: "Car kit", match: /\bcar\b|driving|road trip/, core: ["dash-cam", "phone-mount"], extras: ["charger", "cable"] },
]

const MAX_NEEDS = 8

export function scenarioFor(text: string) {
  return SCENARIOS.find(s => s.match.test(text))
}

export function createMission(input: { goal: string; scenario?: string; budgetCents?: number; owned?: string[]; wanted?: Array<{ slot: string; qty: number }>; style?: Style; onlyWanted?: boolean }): Mission | null {
  const text = normalize(input.goal)
  const scenario = SCENARIOS.find(s => s.id === input.scenario) ?? scenarioFor(text)
  const owned = [...new Set(input.owned ?? [])]
  const wanted = (input.wanted ?? []).filter(w => !owned.includes(w.slot))
  const needs = new Map<string, { slot: string; qty: number; optional: boolean }>()
  for (const w of wanted) needs.set(w.slot, { slot: w.slot, qty: w.qty, optional: false })
  if (scenario && !input.onlyWanted) {
    for (const s of scenario.core) if (!owned.includes(s) && !needs.has(s)) needs.set(s, { slot: s, qty: 1, optional: false })
    for (const s of scenario.extras) if (!owned.includes(s) && !needs.has(s)) needs.set(s, { slot: s, qty: 1, optional: true })
  }
  if (!needs.size) return null
  return {
    goal: input.goal.trim().slice(0, 200),
    scenario: scenario?.id ?? "custom",
    budgetCents: input.budgetCents,
    style: input.style ?? "balanced",
    needs: [...needs.values()].slice(0, MAX_NEEDS),
    owned,
    picks: {},
  }
}

export const missionTitle = (mission: Mission) => SCENARIOS.find(s => s.id === mission.scenario)?.title ?? "Your setup"

function ranked(slot: string, products: MerchantProduct[]) {
  return productsInSlot(slot, products).filter(isAvailable).sort((a, b) => a.priceCents - b.priceCents || a.id.localeCompare(b.id))
}

/** Index of the preferred price tier inside a list sorted by price. */
const tier = (length: number, style: Style) => (style === "saver" ? 0 : style === "premium" ? length - 1 : Math.floor((length - 1) / 2))

/**
 * Deterministic planner. Required items are secured at their lowest price first, then upgraded
 * towards the chosen tier while the budget allows. Optional extras use only what is left.
 */
export type Taste = { likes?: string[]; avoids?: string[] }

const conflicting = (a: MerchantProduct, b: MerchantProduct) => checkFit(a, b).state === "no"

/** How the chosen items fit each other. Pairs that need no connection are left out. */
export function compatibilityNotes(lines: PlanLine[]) {
  const works: string[] = []
  const conditions: string[] = []
  const conflicts: string[] = []
  lines.forEach((a, i) => lines.slice(i + 1).forEach(b => {
    const fit = checkFit(a.product, b.product)
    const pair = `${a.product.name} + ${b.product.name}`
    if (fit.state === "works") works.push(`${pair}: ${fit.reason}`)
    if (fit.state === "condition") conditions.push(`${pair}: if ${fit.reason}`)
    if (fit.state === "no") conflicts.push(`${pair}: ${fit.reason}`)
  }))
  return { works, conditions, conflicts }
}

export function planMission(mission: Mission, products: MerchantProduct[], taste: Taste = {}): Plan {
  const budget = mission.budgetCents ?? Number.MAX_SAFE_INTEGER
  const lines: PlanLine[] = []
  const missing: Plan["missing"] = []
  let total = 0

  const add = (need: Mission["needs"][number], product: MerchantProduct, options: MerchantProduct[], reason: string) => {
    lines.push({ slot: need.slot, label: slotById(need.slot)?.label ?? need.slot, qty: need.qty, optional: need.optional, product, reason, alternatives: options.filter(p => p.id !== product.id) })
    total += product.priceCents * need.qty
  }

  const ordered = [...mission.needs].sort((a, b) => Number(a.optional) - Number(b.optional))
  const pending: Array<{ need: Mission["needs"][number]; options: MerchantProduct[] }> = []
  for (const need of ordered) {
    const all = ranked(need.slot, products)
    // Avoided brands are left out; preferred brands narrow the choice when they offer this item.
    const allowed = all.filter(p => !taste.avoids?.includes(p.brand))
    const liked = allowed.filter(p => taste.likes?.includes(p.brand))
    const preferred = liked.length ? liked : allowed
    const fits = preferred.filter(p => !lines.some(l => conflicting(l.product, p)))
    const options = fits.length ? fits : preferred
    const picked = all.find(p => p.id === mission.picks[need.slot])
    const label = slotById(need.slot)?.label ?? need.slot
    if (picked) add(need, picked, allowed, "You chose this one.")
    else if (!options.length) missing.push({ slot: need.slot, label, reason: "Nothing in stock for this." })
    else pending.push({ need, options })
  }

  // Required items: reserve the cheapest of each so an expensive first item cannot starve the rest.
  const required = pending.filter(p => !p.need.optional)
  let reserve = required.reduce((sum, p) => sum + p.options[0].priceCents * p.need.qty, 0)
  for (const { need, options: listed } of required) {
    const free = listed.filter(p => !lines.some(l => conflicting(l.product, p)))
    const options = free.length ? free : listed
    const min = options[0].priceCents * need.qty
    reserve -= min
    if (total + min > budget) {
      missing.push({ slot: need.slot, label: slotById(need.slot)!.label, reason: "Does not fit the budget." })
      continue
    }
    const room = budget - total - reserve
    const target = options[tier(options.length, mission.style)]
    const product = target.priceCents * need.qty <= room ? target : [...options].reverse().find(p => p.priceCents * need.qty <= room) ?? options[0]
    add(need, product, options, product === target
      ? mission.style === "saver" ? "Lowest listed price for this need." : mission.style === "premium" ? "Highest price tier in the catalog." : "Middle price tier: a sensible default."
      : "Best tier that still leaves room for the rest of your list.")
  }

  for (const { need, options } of pending.filter(p => p.need.optional)) {
    // Without a budget, extras stay suggestions rather than silently inflating the total.
    if (mission.budgetCents === undefined) continue
    const room = budget - total
    const target = options[tier(options.length, mission.style)]
    const product = target.priceCents * need.qty <= room ? target : options[0].priceCents * need.qty <= room ? options[0] : null
    if (product) add(need, product, options, "Optional extra that fits the money left.")
    else missing.push({ slot: need.slot, label: slotById(need.slot)!.label, reason: "Optional: no room left in the budget." })
  }

  return { lines, totalCents: total, missing, overByCents: Math.max(0, total - budget) }
}

/* ---------- edits used by chat and by the cards ---------- */

export const withPick = (mission: Mission, productId: string, products: MerchantProduct[]): Mission => {
  const product = products.find(p => p.id === productId)
  const slot = product && slotOfKind(product.kind)?.id
  if (!slot) return mission
  const exists = mission.needs.some(n => n.slot === slot)
  return {
    ...mission,
    owned: mission.owned.filter(s => s !== slot),
    needs: exists ? mission.needs : [...mission.needs, { slot, qty: 1, optional: false }].slice(0, MAX_NEEDS),
    picks: { ...mission.picks, [slot]: productId },
  }
}
export const withOwned = (mission: Mission, slot: string): Mission => {
  const picks = { ...mission.picks }
  delete picks[slot]
  return { ...mission, picks, owned: [...new Set([...mission.owned, slot])], needs: mission.needs.filter(n => n.slot !== slot) }
}
export const withoutNeed = (mission: Mission, slot: string): Mission => {
  const picks = { ...mission.picks }
  delete picks[slot]
  return { ...mission, picks, needs: mission.needs.filter(n => n.slot !== slot) }
}
export const withNeed = (mission: Mission, slot: string, qty = 1): Mission => ({
  ...mission,
  owned: mission.owned.filter(s => s !== slot),
  needs: [...mission.needs.filter(n => n.slot !== slot), { slot, qty, optional: false }].slice(-MAX_NEEDS),
})

export function isMission(value: unknown): value is Mission | null {
  if (value === null) return true
  if (!value || typeof value !== "object") return false
  const m = value as Partial<Mission>
  return typeof m.goal === "string" && typeof m.scenario === "string" &&
    (m.budgetCents === undefined || (Number.isInteger(m.budgetCents) && m.budgetCents > 0)) &&
    (m.style === "saver" || m.style === "balanced" || m.style === "premium") &&
    Array.isArray(m.needs) && m.needs.every(n => n && typeof n.slot === "string" && Number.isInteger(n.qty) && n.qty > 0) &&
    Array.isArray(m.owned) && m.owned.every(s => typeof s === "string") &&
    !!m.picks && typeof m.picks === "object" && Object.values(m.picks).every(v => typeof v === "string")
}


