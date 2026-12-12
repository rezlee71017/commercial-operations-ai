import type { MerchantProduct, Proposal } from "../types"

// Words that name a product type. Every type the shopper names must end up in the bundle.
const NAMED_KINDS: Array<[RegExp, string]> = [
  [/\b(headsets?|headphones?)\b/i, "Headphones"],
  [/\bear ?buds?\b/i, "Earbuds"],
  [/\bspeakers?\b/i, "Speakers"],
  [/\blaptops?\b/i, "Laptops"],
  [/\bkeyboards?\b/i, "Keyboards"],
  [/\b(mouse|mice)\b/i, "Mice"],
  [/\bmonitors?\b/i, "Monitors"],
  [/\b(docks?|usb[- ]?c hubs?)\b/i, "Docks and hubs"],
  [/\bchargers?\b/i, "Chargers"],
  [/\bpower ?banks?\b/i, "Power banks"],
  [/\b(microphones?|mics?)\b/i, "Microphones"],
  [/\btripods?\b/i, "Tripods"],
  [/\bwebcams?\b/i, "Webcams"],
  [/\b(security|smart|home) cam(era)?s?\b/i, "Smart cameras"],
  [/\bdash ?cams?\b/i, "Dash cams"],
  [/\brouters?\b/i, "Routers"],
  [/\bsmart ?watch(es)?\b/i, "Smartwatches"],
]

// Used when the shopper describes an activity, and to pick optional accessories.
const SCENARIOS: Array<{ terms: RegExp; name: string; core: string[]; extras: string[] }> = [
  { terms: /security|surveillance|home safety/i, name: "Home security setup", core: ["Smart cameras"], extras: ["Smart sensors", "Smart plugs"] },
  { terms: /creator|stream|podcast|video|record|photo/i, name: "Creator setup", core: ["Microphones"], extras: ["Lighting", "Tripods"] },
  { terms: /work|office|desk|study/i, name: "Work setup", core: ["Keyboards", "Mice"], extras: ["Docks and hubs", "Stands"] },
  { terms: /travel|trip|flight/i, name: "Travel setup", core: ["Travel adapters"], extras: ["Power banks", "Travel organizers"] },
  { terms: /\bcar\b|driving/i, name: "Car setup", core: ["Dash cams"], extras: ["Phone mounts"] },
  { terms: /music|audio|listening|calls/i, name: "Audio setup", core: ["Headphones"], extras: ["Chargers"] },
]

const EXTRAS_FOR: Record<string, string[]> = {
  Headphones: ["Chargers"],
  Earbuds: ["Chargers"],
  Laptops: ["Mice", "Keyboards", "Laptop sleeves", "Docks and hubs"],
  Keyboards: ["Mice", "Docks and hubs"],
  Mice: ["Keyboards"],
  Microphones: ["Lighting", "Tripods"],
  "Smart cameras": ["Smart sensors", "Smart plugs"],
}

const MAX_ITEMS = 4

export function buildGoalBundle(goal: string, budgetCents: number, products: MerchantProduct[], fallback: Proposal): Proposal | null {
  const scenario = SCENARIOS.find(item => item.terms.test(goal))
  const named = NAMED_KINDS.filter(([terms]) => terms.test(goal)).map(([, kind]) => kind)
  const required = named.length ? [...new Set(named)] : scenario?.core ?? []
  if (!required.length || required.length > MAX_ITEMS) return null

  const byId = new Map(products.map(product => [product.id, product]))
  const available = products
    .filter(product => product.stock > 0 && product.priceCents > 0)
    .sort((a, b) => a.priceCents - b.priceCents || a.id.localeCompare(b.id))
  const totalOf = (items: MerchantProduct[]) => items.reduce((sum, item) => sum + item.priceCents, 0)

  // Seller rules: an item that lists compatible products needs at least one of them in the bundle.
  const complete = (items: MerchantProduct[]): MerchantProduct[] | null => {
    const result = [...items]
    for (let index = 0; index < result.length; index++) {
      const item = result[index]
      if (!item.compatibleWith.length || item.compatibleWith.some(id => result.some(other => other.id === id))) continue
      const partners = item.compatibleWith.flatMap(id => byId.get(id) ?? []).filter(partner => partner.stock > 0 && partner.priceCents > 0)
      const allowed = [...required, ...(EXTRAS_FOR[item.kind] ?? []), ...(scenario?.extras ?? [])]
      const partner = partners.filter(candidate => allowed.includes(candidate.kind)).sort((a, b) => allowed.indexOf(a.kind) - allowed.indexOf(b.kind) || a.priceCents - b.priceCents)[0]
      if (!partner) return null
      result.push(partner)
    }
    return result.length <= MAX_ITEMS && totalOf(result) <= budgetCents ? result : null
  }

  // Depth-first over required types, cheapest first, until a valid combination is found.
  const pick = (index: number, chosen: MerchantProduct[]): MerchantProduct[] | null => {
    if (index === required.length) return complete(chosen)
    for (const candidate of available.filter(product => product.kind === required[index])) {
      if (totalOf(chosen) + candidate.priceCents > budgetCents) break
      const found = pick(index + 1, [...chosen, candidate])
      if (found) return found
    }
    return null
  }

  let selected = pick(0, [])
  // A single named item without partners cannot form a bundle; try items that can.
  if (required.length === 1) {
    const mains = available.filter(product => product.kind === required[0])
    const withPartner = mains.map(main => complete([main])).find(items => items && items.length >= 2)
    if (withPartner) selected = withPartner
  }
  if (!selected) return null

  const extras = [...new Set([...required.flatMap(kind => EXTRAS_FOR[kind] ?? []), ...(scenario?.extras ?? [])])]
  for (const kind of extras) {
    if (selected.length >= 3) break
    if (selected.some(item => item.kind === kind)) continue
    for (const candidate of available.filter(product => product.kind === kind)) {
      const next = complete([...selected, candidate])
      if (next) { selected = next; break }
    }
  }
  if (selected.length < 2) return null

  return {
    ...fallback,
    name: scenario?.name ?? "Goal-matched setup",
    explanation: `In-stock catalog products for: ${goal.trim()}. Lowest-priced valid combination; the server quote checks it again.`,
    items: selected.map(product => ({ productId: product.id, qty: 1 })),
    discountPct: 0,
  }
}
