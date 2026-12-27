import type { MerchantProduct, Proposal, PublicProduct } from "../types"
import { buildGoalBundle } from "./bundle-builder"

// One engine for the customer "decide for me" tools: needs -> three setups -> verdict -> gaps.
// Everything here is deterministic and reads only catalog fields. No LLM, no invented numbers.

export type Tier = "lowest" | "balanced" | "performance"
export const TIER_LABEL: Record<Tier, string> = { lowest: "Saver", balanced: "Balanced", performance: "Pro" }

export type Need = { id: string; label: string; blurb: string; goal: string }

// Goals are phrased so the existing bundle builder recognises their product types.
export const NEEDS: Need[] = [
  { id: "calls", label: "Home office for video calls", blurb: "Webcam and headphones that work together", goal: "Home office for video calls" },
  { id: "desk", label: "Desk work setup", blurb: "Keyboard and mouse with the right extras", goal: "desk work setup with keyboard and mouse" },
  { id: "creator", label: "Creator and podcast kit", blurb: "Microphone plus lighting or a tripod", goal: "creator kit with a microphone for a podcast" },
  { id: "security", label: "Home security", blurb: "Smart camera with sensors", goal: "home security with a smart camera" },
  { id: "travel", label: "Travel power", blurb: "Power bank and charger", goal: "travel trip with a power bank and charger" },
  { id: "car", label: "Car upgrade", blurb: "Dash cam and mounts", goal: "car driving setup with a dash cam" },
  { id: "music", label: "Music and focus", blurb: "Headphones and a charger", goal: "music listening with headphones" },
]

export type BudgetBand = "tight" | "standard" | "flexible"
export const BAND_LABEL: Record<BudgetBand, string> = { tight: "Keep it tight", standard: "Balanced spend", flexible: "I can stretch" }
const BAND_TIER: Record<BudgetBand, Tier> = { tight: "lowest", standard: "balanced", flexible: "performance" }
const BIG_BUDGET_CENTS = 1_000_000_00

const productOf = (products: MerchantProduct[], id: string) => products.find(product => product.id === id)
export const totalCents = (proposal: Proposal, products: MerchantProduct[]) =>
  proposal.items.reduce((sum, line) => sum + (productOf(products, line.productId)?.priceCents ?? 0) * line.qty, 0)

/** The three setups for a goal, each with its real catalog total. `null` when the goal cannot be matched. */
export function tierSetups(goal: string, budgetCents: number, products: MerchantProduct[], fallback: Proposal) {
  return (Object.keys(TIER_LABEL) as Tier[]).map(tier => {
    const proposal = buildGoalBundle(goal, budgetCents, products, fallback, tier)
    return { tier, proposal, totalCents: proposal ? totalCents(proposal, products) : null }
  })
}

const ceilToTenDollars = (cents: number) => Math.ceil(cents / 1000) * 1000

/** Quick Start Quiz result. The budget is read from what the catalog really costs, rounded up to $10, so it always yields a match when one exists. */
export function quizResult(needId: string, band: BudgetBand, products: MerchantProduct[], fallback: Proposal) {
  const need = NEEDS.find(item => item.id === needId)
  if (!need) return null
  const setups = tierSetups(need.goal, BIG_BUDGET_CENTS, products, fallback)
  const wanted = setups.find(item => item.tier === BAND_TIER[band])
  if (!wanted?.totalCents) return null
  // The catalog builder can price a "Saver" setup above a "Balanced" one, so a wider band never gets a smaller budget.
  const order: Tier[] = ["lowest", "balanced", "performance"]
  const upTo = setups.filter(item => order.indexOf(item.tier) <= order.indexOf(wanted.tier) && item.totalCents)
  const total = Math.max(...upTo.map(item => item.totalCents ?? 0))
  return { goal: need.goal, budgetCents: ceilToTenDollars(total), tier: BAND_TIER[band] }
}

const specCount = (items: MerchantProduct[]) => items.reduce((sum, item) => sum + Object.keys(item.specs).length, 0)
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

export type Verdict = { recommended: Tier; headline: string; reasons: string[] }

/**
 * Decision Verdict: a plain-language pick between Saver, Balanced and Pro.
 * It compares real totals and the number of recorded spec fields. It never claims performance or quality.
 */
export function decisionVerdict(setups: Array<{ tier: Tier; items: MerchantProduct[] }>): Verdict | null {
  const valid = setups.filter(setup => setup.items.length >= 2)
  if (valid.length < 2) return null
  const sum = (items: MerchantProduct[]) => items.reduce((total, item) => total + item.priceCents, 0)
  const by = new Map(valid.map(setup => [setup.tier, setup]))
  const saver = by.get("lowest")
  const balanced = by.get("balanced")
  const pro = by.get("performance")
  const money = (cents: number) => `$${(cents / 100).toFixed(2)}`
  const reasons: string[] = []

  let recommended: Tier = balanced ? "balanced" : saver ? "lowest" : "performance"
  if (saver && balanced) {
    const extra = sum(balanced.items) - sum(saver.items)
    const extraSpecs = specCount(balanced.items) - specCount(saver.items)
    if (extra <= 0) reasons.push("Balanced costs the same as Saver or less, so Saver adds nothing.")
    else if (pct(extra, sum(saver.items)) <= 20) reasons.push(`Balanced costs ${money(extra)} more than Saver (${pct(extra, sum(saver.items))}%)${extraSpecs > 0 ? ` and records ${extraSpecs} more specification fields.` : "."}`)
    else {
      recommended = "lowest"
      reasons.push(`Balanced costs ${money(extra)} more than Saver (${pct(extra, sum(saver.items))}%), a large step for ${extraSpecs > 0 ? `${extraSpecs} more recorded fields` : "no extra recorded detail"}.`)
    }
  }
  if (balanced && pro) {
    const extra = sum(pro.items) - sum(balanced.items)
    const extraSpecs = specCount(pro.items) - specCount(balanced.items)
    const detail = extraSpecs > 0 ? ` and records ${extraSpecs} more specification fields` : ""
    if (extra <= 0) {
      const price = extra < 0 ? `${money(-extra)} less than` : "the same as"
      if (extraSpecs >= 0 && recommended === "balanced") recommended = "performance"
      reasons.push(`Pro costs ${price} Balanced${detail}.`)
    } else if (pct(extra, sum(balanced.items)) <= 15 && extraSpecs > 0 && recommended === "balanced") {
      recommended = "performance"
      reasons.push(`Pro is only ${money(extra)} above Balanced (${pct(extra, sum(balanced.items))}%)${detail}.`)
    } else {
      reasons.push(`Pro costs ${money(extra)} more than Balanced (${pct(extra, sum(balanced.items))}%)${extraSpecs > 0 ? ` for ${extraSpecs} more recorded fields.` : " without more recorded detail."}`)
    }
  }
  const picked = by.get(recommended)
  const headline = `${TIER_LABEL[recommended]} is the best value on the recorded numbers${picked ? ` (${money(sum(picked.items))})` : ""}.`
  reasons.push("Based on listed prices and recorded specifications only. It is not a performance test.")
  return { recommended, headline, reasons }
}

export type SetupGaps = {
  conflicts: Array<{ a: PublicProduct; b: PublicProduct }>
  suggestions: Array<{ product: PublicProduct; because: PublicProduct }>
}

/** Setup Gap Detector: recorded conflicts inside the selection, and complementary products the shopper does not have yet. */
export function setupGaps(selectedIds: string[], products: PublicProduct[], limit = 3): SetupGaps {
  const selected = selectedIds.flatMap(id => products.find(product => product.id === id) ?? [])
  const chosen = new Set(selected.map(product => product.id))
  const chosenKinds = new Set(selected.map(product => product.kind))
  const conflicts: SetupGaps["conflicts"] = []
  for (const a of selected) {
    for (const b of selected) {
      if (a.id < b.id && (a.compatibility[b.id] === "conflict" || b.compatibility[a.id] === "conflict")) conflicts.push({ a, b })
    }
  }
  const suggestions: SetupGaps["suggestions"] = []
  const seen = new Set<string>()
  for (const owner of selected) {
    for (const id of owner.complementaryWith) {
      const product = products.find(item => item.id === id)
      if (!product || chosen.has(id) || seen.has(id)) continue
      if (chosenKinds.has(product.kind)) continue // the shopper already has this kind of product
      if (!product.isSynthetic && product.stock <= 0) continue
      if (selected.some(item => item.compatibility[id] === "conflict" || product.compatibility[item.id] === "conflict")) continue
      seen.add(id)
      suggestions.push({ product, because: owner })
    }
  }
  suggestions.sort((x, y) => x.product.priceCents - y.product.priceCents || x.product.id.localeCompare(y.product.id))
  return { conflicts, suggestions: suggestions.slice(0, limit) }
}

export type Upgrade = { product: PublicProduct; priceDeltaCents: number; extraSpecKeys: string[]; strengths: string[] }

/** Upgrade Finder: same product type, available, priced higher, ranked by recorded specification fields. */
export function upgradeOptions(ownedId: string, products: PublicProduct[], limit = 3): Upgrade[] {
  const owned = products.find(product => product.id === ownedId)
  if (!owned) return []
  return products
    .filter(item => item.id !== owned.id && item.kind === owned.kind && item.specs.Part === owned.specs.Part && item.priceCents > owned.priceCents && (item.isSynthetic || item.stock > 0))
    .map(item => ({
      product: item,
      priceDeltaCents: item.priceCents - owned.priceCents,
      extraSpecKeys: Object.keys(item.specs).filter(key => !(key in owned.specs)),
      strengths: item.strengths.slice(0, 2),
    }))
    .sort((a, b) => (b.extraSpecKeys.length - a.extraSpecKeys.length) || (a.priceDeltaCents - b.priceDeltaCents) || a.product.id.localeCompare(b.product.id))
    .slice(0, limit)
}

export type DealBreakers = { excludedBrands: string[]; inStockOnly: boolean; maxPriceCents?: number }
export const NO_DEAL_BREAKERS: DealBreakers = { excludedBrands: [], inStockOnly: false }

/** Deal-breakers remove products from the candidate pool before any setup is built. */
export function applyDealBreakers<T extends PublicProduct>(products: T[], rules: DealBreakers): T[] {
  const excluded = new Set(rules.excludedBrands)
  return products.filter(product =>
    !excluded.has(product.brand)
    && (!rules.inStockOnly || (!product.isSynthetic && product.stock > 0))
    && (rules.maxPriceCents === undefined || product.priceCents <= rules.maxPriceCents))
}

// Plain definitions of standard industry terms. Matched on the recorded spec name or value; no product claims.
const GLOSSARY: Array<[RegExp, string, string]> = [
  [/\banc\b|noise cancell?ation/i, "ANC", "Active noise cancellation: microphones and electronics cancel steady background sound such as engine hum."],
  [/\bmah\b/i, "mAh", "Milliampere-hours: battery capacity. Compare only within the same voltage and device type."],
  [/multipoint/i, "Multipoint", "Stays connected to two devices at once, for example a phone and a laptop."],
  [/wi-?fi ?6e?/i, "Wi-Fi 6", "A newer Wi-Fi standard that handles many devices better than Wi-Fi 5. Your router must support it too."],
  [/usb-?c/i, "USB-C", "A reversible connector. Charging speed and data speed depend on the cable and port, not the shape alone."],
  [/\bpd\b|power delivery/i, "Power Delivery", "A USB-C fast-charging standard. The charger, cable and device must all support the wattage."],
  [/\bips\b/i, "IPS", "A panel type known for wide viewing angles and steady colour."],
  [/oled/i, "OLED", "Each pixel makes its own light, which allows deep blacks."],
  [/refresh rate|\bhz\b/i, "Refresh rate", "How many times per second the screen redraws. Higher feels smoother in motion."],
  [/\bssd\b/i, "SSD", "Flash storage with no moving parts. Faster to start and open files than a hard disk."],
  [/\bnits?\b|brightness/i, "Nits", "A measure of screen brightness. Higher is easier to read in daylight."],
  [/bluetooth/i, "Bluetooth", "Short-range wireless link. The version number matters less than your device supporting it."],
  [/ip[0-9]{2}/i, "IP rating", "Ingress Protection: the first digit is dust resistance and the second is water resistance."],
  [/beamforming/i, "Beamforming mic", "Several microphones focus on your voice and reduce sound from other directions."],
]

/** Returns a short definition for a spec name and value, or null when the term is not a known standard term. */
export function glossaryFor(specKey: string, specValue = ""): { term: string; meaning: string } | null {
  const text = `${specKey} ${specValue}`
  const hit = GLOSSARY.find(([pattern]) => pattern.test(text))
  return hit ? { term: hit[1], meaning: hit[2] } : null
}

// ---- Gift Finder ----------------------------------------------------------------------------

export const GIFT_RECIPIENTS: Array<{ id: string; label: string; needId: string }> = [
  { id: "calls", label: "Someone who works from home", needId: "calls" },
  { id: "desk", label: "A student or office worker", needId: "desk" },
  { id: "creator", label: "A creator or podcaster", needId: "creator" },
  { id: "security", label: "A new homeowner", needId: "security" },
  { id: "travel", label: "A frequent traveller", needId: "travel" },
  { id: "car", label: "A driver", needId: "car" },
  { id: "music", label: "A music lover", needId: "music" },
  { id: "remote-parent", label: "A parent calling family", needId: "calls" },
  { id: "manager", label: "A team lead in many meetings", needId: "calls" },
  { id: "coder", label: "A programmer", needId: "desk" },
  { id: "streamer", label: "A new streamer", needId: "creator" },
  { id: "renter", label: "Someone who just moved", needId: "security" },
  { id: "commuter", label: "A daily commuter", needId: "music" },
  { id: "roadtrip", label: "A road-trip fan", needId: "car" },
]

export type GiftIdeas = { recipientLabel: string; set: Proposal | null; setTotalCents: number | null; singles: MerchantProduct[] }

const isAvailable = (product: MerchantProduct) => (product.isSynthetic || product.stock > 0) && product.priceCents > 0

/**
 * Gift Finder: for a recipient type and a budget, one gift set that uses as much of the budget as the catalog allows,
 * plus up to three single gifts (different product types) that stay under the budget. Catalog data only.
 */
export function giftIdeas(recipientId: string, budgetCents: number, products: MerchantProduct[], fallback: Proposal): GiftIdeas | null {
  const recipient = GIFT_RECIPIENTS.find(item => item.id === recipientId)
  const need = recipient && NEEDS.find(item => item.id === recipient.needId)
  if (!recipient || !need || !Number.isFinite(budgetCents) || budgetCents <= 0) return null

  const within = tierSetups(need.goal, budgetCents, products, fallback).filter(item => item.proposal && item.totalCents)
  // Best use of the budget; on a tie the Balanced one.
  const best = [...within].sort((a, b) => (b.totalCents ?? 0) - (a.totalCents ?? 0) || (a.tier === "balanced" ? -1 : 1))[0]

  const pool = new Map<string, MerchantProduct>()
  for (const setup of tierSetups(need.goal, BIG_BUDGET_CENTS, products, fallback)) {
    for (const line of setup.proposal?.items ?? []) {
      const product = productOf(products, line.productId)
      if (product && isAvailable(product) && product.priceCents <= budgetCents) pool.set(product.id, product)
    }
  }
  const perKind = new Map<string, MerchantProduct>()
  for (const product of [...pool.values()].sort((a, b) => b.priceCents - a.priceCents || a.id.localeCompare(b.id))) {
    if (!perKind.has(product.kind)) perKind.set(product.kind, product)
  }
  return {
    recipientLabel: recipient.label,
    set: best?.proposal ?? null,
    setTotalCents: best?.totalCents ?? null,
    singles: [...perKind.values()].slice(0, 3),
  }
}

// ---- My Setup -------------------------------------------------------------------------------

export type SetupReport = {
  owned: PublicProduct[]
  gaps: SetupGaps
  upgrades: Array<{ owned: PublicProduct; options: Upgrade[] }>
}

/** My Setup: what the shopper says they own, what is missing around it, and what could replace each item. Unknown ids are ignored. */
export function mySetupReport(ownedIds: string[], products: PublicProduct[]): SetupReport {
  const owned = [...new Set(ownedIds)].flatMap(id => products.find(product => product.id === id) ?? [])
  return {
    owned,
    gaps: setupGaps(owned.map(product => product.id), products, 4),
    upgrades: owned.map(item => ({ owned: item, options: upgradeOptions(item.id, products, 2) })).filter(entry => entry.options.length > 0),
  }
}
