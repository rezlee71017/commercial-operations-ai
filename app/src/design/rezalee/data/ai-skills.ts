import type { MerchantProduct } from "../types"
import { priceHistory, SAMPLE_HISTORY_NOTE } from "../../../core/price-history"
import { reviewCart } from "./chat-actions"
import { checkFit } from "./compatibility"
import { upgradeOptions } from "./needs"
import { findComplementaryProducts } from "./recommendations"
import { findSlots, isAvailable, normalize, slotById, slotOfKind } from "./taxonomy"
import { findProducts, parseBudgetCents } from "./understand"

/** Things the assistant does itself, from catalog records: exact numbers, no model, no API quota. */
export type SkillReply = { text: string; productIds?: string[]; comparisonIds?: string[]; cartReview?: boolean; addIds?: string[]; saveIds?: string[]; suggestions?: string[] }
export type SkillContext = { products: MerchantProduct[]; cart: Array<{ productId: string; qty: number; unitPriceCents: number }>; shownIds: string[]; budgetCents?: number; ownedIds?: string[]; ownedSlots?: string[] }

// Only a request to save. "How do I save money on these?" and "don't save these" must not write anything.
const SAVE = /^(?:(?:please|can you|could you|ok|okay|now|and)[,\s]+)*(?:save|keep|bookmark)\s+(?:(?:these|this|those|them|it)\b|(?:(?:my|the)\s+)?(?:cart|bag|basket|list|plan|setup|products?|items?|wishlist)\b|.*\bto (?:my )?(?:plan|list|wishlist|setup)\b)/
// What people add to each device, most useful first. "Can connect" alone would also offer a car scanner for a laptop.
export const PARTNERS: Record<string, string[]> = {
  laptop: ["mouse", "monitor", "dock", "keyboard", "laptop-stand", "laptop-sleeve", "headphones", "webcam"],
  phone: ["charger", "earbuds", "power-bank", "cable", "phone-mount"],
  tablet: ["tablet-keyboard", "charger", "headphones", "power-bank"],
}
const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`
const CART = /\b(cart|bag|basket|pocket)\b/
const ANALYZE = /\b(analy[sz]e|analysis|review|evaluate|assess|rate|check|opinion|advice)\b/

function analyzeCart({ products, cart, budgetCents }: SkillContext): SkillReply {
  const { items, extras, totalCents } = reviewCart(cart, products)
  if (!items.length) return { text: "Your cart is empty, so there is nothing to analyze yet.", suggestions: ["Good, better, best headphones", "Gift under $100"] }
  const ids = new Set(items.map(i => i.product.id))
  const linked = items.filter(i => i.product.compatibleWith?.some(id => ids.has(id))).map(i => i.product.name)
  const savings = items.reduce((sum, i) => sum + (i.cheaper ? (i.unitPriceCents - i.cheaper.priceCents) * i.qty : 0), 0)
  const lines = [`${items.length} product(s), total ${money(totalCents)}.`]
  if (budgetCents) lines.push(totalCents <= budgetCents ? `Within your ${money(budgetCents)} budget, ${money(budgetCents - totalCents)} left.` : `Over your ${money(budgetCents)} budget by ${money(totalCents - budgetCents)}.`)
  if (items.length > 1) lines.push(linked.length ? `The catalog lists a compatibility link for: ${linked.join(", ")}.` : "The catalog does not confirm compatibility between these items.")
  for (const i of items) if (i.product.limitation) lines.push(`• ${i.product.name}: ${i.product.limitation}`)
  if (savings > 0) lines.push(`Cheaper same-type alternatives could save up to ${money(savings)}; check their trade-offs below.`)
  if (extras.length) lines.push(`Often paired: ${extras.map(p => p.name).join(", ")}.`)
  return { text: lines.join("\n"), cartReview: true, suggestions: ["What goes well with my cart?", "Save my cart to my plan"] }
}

const UPGRADE_ONE = /^(?:(?:please|can you|could you|how (?:can|do|should) i)\s+)?upgrade (?:from )?(?:my |the )(.+?)[?.!]*$/
const UPGRADE_ALL = /^(?:what (?:should|can|could) i upgrade(?: next| first)?|upgrade (?:advice|advisor)|(?:upgrade|improve) my (?:setup|gear|desk)|what(?:'s| is) missing (?:from|in) my setup)[?.!]*$/
const HISTORY = /^(?:(?:show|what(?:'s| is))\s+(?:me\s+)?(?:the\s+)?)?price history (?:of|for) (.+?)[?.!]*$/

/** One recorded next step up, with the price difference and what the catalog adds. */
function upgradeLines(owned: MerchantProduct, products: MerchantProduct[], limit: number) {
  return upgradeOptions(owned.id, products, limit).map(u => {
    const added = u.extraSpecKeys.length ? `also records ${u.extraSpecKeys.slice(0, 3).join(", ")}` : u.strengths.join(", ") || "compare the specs"
    return { id: u.product.id, line: `• ${u.product.name}, ${money(u.product.priceCents)} (+${money(u.priceDeltaCents)}): ${added}` }
  })
}

function upgradeOne(query: string, { products, ownedIds = [] }: SkillContext): SkillReply {
  const slot = findSlots(normalize(query))[0]?.slot
  const exact = products.find(p => p.name.toLowerCase() === query.toLowerCase())
  const owned = exact ?? products.find(p => ownedIds.includes(p.id) && (slot ? slotOfKind(p.kind)?.id === slot : query.includes(p.name.toLowerCase())))
  if (!owned) {
    const named = findProducts(query, products)
    if (named.length === 1) return upgradeOne(named[0].name.toLowerCase(), { products, ownedIds, cart: [], shownIds: [] })
    if (!named.length) return { text: "I could not find that product. Name the model you have, as it is shown in the store." }
    return { text: "Which model do you have? Name it, or open it in the store and choose “I own this”.", productIds: named.slice(0, 3).map(p => p.id) }
  }
  const options = upgradeLines(owned, products, 3)
  if (!options.length) return { text: `The catalog has nothing of the same type above ${owned.name}. Keeping it is a reasonable choice.` }
  return { text: [`Above ${owned.name}, from recorded catalog fields. A higher price alone does not mean better for you:`, ...options.map(o => o.line)].join("\n"), comparisonIds: [owned.id, ...options.map(o => o.id)] }
}

function upgradeAll({ products, ownedIds = [], ownedSlots = [] }: SkillContext): SkillReply {
  const owned = products.filter(p => ownedIds.includes(p.id))
  const have = new Set([...ownedSlots, ...owned.map(p => slotOfKind(p.kind)?.id ?? p.kind)])
  if (!have.size) return { text: "Tell me what you already have first, for example “I have a laptop and a mouse”, or open a product and choose “I own this”." }
  const lines: string[] = []
  const ids: string[] = []
  // Gaps first: something missing usually helps more than replacing something that works.
  const missing = [...new Set(Object.entries(PARTNERS).filter(([host]) => have.has(host)).flatMap(([, list]) => list))].filter(slot => !have.has(slot)).slice(0, 3)
  for (const slot of missing) {
    const pick = products.filter(p => isAvailable(p) && slotOfKind(p.kind)?.id === slot).sort((a, b) => a.priceCents - b.priceCents)[0]
    if (!pick) continue
    lines.push(`• Add ${slotById(slot)?.label.toLowerCase()}: from ${money(pick.priceCents)} (${pick.name})`)
    ids.push(pick.id)
  }
  for (const item of owned.slice(0, 3)) {
    const [next] = upgradeLines(item, products, 1)
    if (!next) continue
    lines.push(`Step up from ${item.name}:`, next.line)
    ids.push(next.id)
  }
  if (!lines.length) return { text: "I see no clear gap or higher model for what you listed. Add the exact models with “I own this” for a closer look." }
  if (!owned.length) lines.push("I do not know your exact models, so I cannot say yours should be replaced.")
  return { text: ["Based on what you told me you have:", ...lines].join("\n"), productIds: ids.slice(0, 6) }
}

function historyReply(query: string, { products, shownIds }: SkillContext): SkillReply {
  const named = /^(?:this|it|that)(?: one)?$/.test(query) ? products.filter(p => p.id === shownIds[0]) : findProducts(query, products)
  if (named.length !== 1) return named.length ? { text: "Which one? Name the exact product.", productIds: named.slice(0, 3).map(p => p.id) } : { text: "I could not find that product in the catalog." }
  const [p] = named
  const history = priceHistory(p.id, p.priceCents)
  return { text: `${p.name} is ${money(p.priceCents)} today. Over the last 12 weeks: low ${money(history.lowCents)}, high ${money(history.highCents)}.\n${SAMPLE_HISTORY_NOTE}`, productIds: [p.id], suggestions: [`Watch ${p.name}`] }
}

export function runSkill(input: string, context: SkillContext): SkillReply | null {
  const text = input.toLowerCase().trim()
  const { products, cart, shownIds } = context
  const byId = new Map(products.map(p => [p.id, p]))
  if (/\bwhat (can|do) you (do|help)\b|^help$/.test(text))
    return { text: "I can:\n• analyze your cart\n• suggest what goes with a product\n• show good, better, best options\n• find gifts within a budget\n• price a whole shopping list\n• suggest upgrades for what you own\n• show a sample price history\n• compare, build setups, change your cart, save a plan and watch prices", suggestions: ["Analyze my cart", "Good, better, best headphones", "Gift under $100", "Shopping list: mouse, keyboard, monitor"] }
  if (CART.test(text) && ANALYZE.test(text)) return analyzeCart(context)
  if (UPGRADE_ALL.test(text)) return upgradeAll(context)
  const upgrade = text.match(UPGRADE_ONE)
  if (upgrade) return upgradeOne(upgrade[1], context)
  const history = text.match(HISTORY)
  if (history) return historyReply(history[1], context)
  if (SAVE.test(text)) {
    const ids = CART.test(text) ? cart.map(l => l.productId) : shownIds
    return ids.length ? { text: `Saved ${ids.length} product(s) to your shopping plan. It stays after a reload.`, saveIds: ids } : { text: "There is nothing to save yet. Ask me for some products first." }
  }
  if (/\b(goes?|pairs?|works?) (well |good )?with\b|\baccessor(y|ies) for\b/.test(text)) {
    const named = findProducts(text.replace(/.*\b(with|for)\b/, "").replace(/\b(this|it|these|my cart|my bag)\b/g, "").trim(), products)[0]
    const base = named ?? byId.get(shownIds[0] ?? "") ?? byId.get(cart[0]?.productId ?? "")
    if (!base) return { text: "Which product should I match? Name it, or add it to your cart first." }
    const found = findComplementaryProducts(base, products).filter(p => isAvailable(p) && !cart.some(l => l.productId === p.id)).slice(0, 3)
    if (found.length) return { text: `These go with ${base.name}. Check each card for the stated compatibility.`, productIds: found.map(p => p.id) }
    // Recorded pairings are sparse (laptops have none), so also read the recorded specifications.
    const partners = PARTNERS[slotOfKind(base.kind)?.id ?? ""]
    const rank = (p: MerchantProduct) => partners?.indexOf(slotOfKind(p.kind)?.id ?? "") ?? 0
    const fits = products
      .filter(p => p.id !== base.id && isAvailable(p) && rank(p) >= 0 && !cart.some(l => l.productId === p.id))
      .map(p => ({ p, fit: checkFit(base, p) }))
      .filter(x => x.fit.state === "works" || x.fit.state === "condition")
      .sort((a, b) => rank(a.p) - rank(b.p) || Number(b.fit.state === "works") - Number(a.fit.state === "works") || a.p.priceCents - b.p.priceCents)
    const picks: typeof fits = []
    for (const x of fits) if (picks.length < 3 && !picks.some(y => rank(y.p) === rank(x.p) && slotOfKind(y.p.kind) === slotOfKind(x.p.kind))) picks.push(x)
    if (picks.length) return { text: [`These can go with ${base.name}, based on recorded specifications:`, ...picks.map(x => `• ${x.p.name}: ${x.fit.state === "condition" ? "works if " : ""}${x.fit.reason}`)].join("\n"), productIds: picks.map(x => x.p.id) }
    const near = products.filter(p => isAvailable(p) && p.category === base.category && p.kind !== base.kind && !cart.some(l => l.productId === p.id)).sort((a, b) => a.priceCents - b.priceCents).slice(0, 3)
    return near.length ? { text: `The catalog records no direct pairing for ${base.name}. These are from the same category; compatibility is not confirmed.`, productIds: near.map(p => p.id) } : { text: `The catalog lists nothing to pair with ${base.name}.` }
  }
  const tiers = text.match(/good,? better,? (?:and |or )?best\s+(.+)/)
  if (tiers) {
    const all = findProducts(tiers[1], products).filter(isAvailable)
    const same = all.filter(p => p.kind === all[0]?.kind).sort((a, b) => a.priceCents - b.priceCents)
    if (same.length < 3) return { text: "I need at least three products of one type for that. Try “headphones” or “monitors”." }
    const picks = [same[0], same[Math.floor(same.length / 2)], same[same.length - 1]]
    return { text: ["Good", "Better", "Best"].map((label, i) => `${label}: ${picks[i].name}, ${money(picks[i].priceCents)}`).join("\n") + "\nTiers are by price; compare the specs before paying more.", comparisonIds: picks.map(p => p.id) }
  }
  if (/\bgift\b/.test(text)) {
    const budget = parseBudgetCents(text) ?? context.budgetCents
    if (!budget) return { text: "What is your gift budget?", suggestions: ["Gift under $50", "Gift under $100", "Gift under $250"] }
    const picks: MerchantProduct[] = []
    for (const p of products.filter(p => isAvailable(p) && p.priceCents <= budget).sort((a, b) => b.priceCents - a.priceCents)) {
      if (!picks.some(x => x.category === p.category)) picks.push(p)
      if (picks.length === 3) break
    }
    return picks.length ? { text: `Three gift ideas from different categories, all within ${money(budget)}.`, productIds: picks.map(p => p.id) } : { text: `Nothing is available under ${money(budget)}.` }
  }
  const list = text.match(/^(?:my )?shopping list\s*:?\s*(.+)/)
  if (list) {
    const wanted = list[1].split(/,|\band\b/).map(s => s.trim()).filter(Boolean).slice(0, 8)
    const picks: MerchantProduct[] = []
    const missing: string[] = []
    for (const item of wanted) {
      const found = findProducts(item, products).filter(p => isAvailable(p) && !picks.includes(p)).sort((a, b) => a.priceCents - b.priceCents)[0]
      if (found) picks.push(found); else missing.push(item)
    }
    if (!picks.length) return { text: "I could not match any item on that list." }
    const total = picks.reduce((sum, p) => sum + p.priceCents, 0)
    return { text: `Lowest-priced match for each item, ${money(total)} in total.${missing.length ? `\nNot found: ${missing.join(", ")}.` : ""}`, productIds: picks.map(p => p.id), addIds: picks.map(p => p.id), suggestions: ["Save these to my plan"] }
  }
  return null
}
