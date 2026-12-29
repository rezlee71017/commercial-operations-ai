import type { MerchantProduct } from "../types"
import { watchFor, type MemoryPatch } from "./memory"
import { createMission, scenarioFor, type Mission, type Style } from "./mission"
import { findSlots, isAvailable, normalize, productsInSlot, slotById } from "./taxonomy"

/**
 * Turns a sentence into something the store can do, without a language model.
 * Anything it is not sure about returns null and goes to the live assistant.
 */
export type Item = { productId: string; qty: number }
export type Intent =
  | { type: "add"; items: Item[]; choose: Array<{ label: string; qty: number; productIds: string[] }>; notFound: string[] }
  | { type: "remove"; items: Item[]; notFound: string[] }
  | { type: "set_qty"; productId: string; qty: number }
  | { type: "clear_cart" }
  | { type: "show_cart" }
  | { type: "review_cart" }
  | { type: "checkout" }
  | { type: "mission"; mission: Mission }
  | { type: "mission_update"; patch: MissionPatch }
  | { type: "search"; slot: string; productIds: string[]; maxCents?: number }
  | { type: "remember"; patch: MemoryPatch }
  | { type: "show_memory" }

export type MissionPatch = { budgetCents?: number; style?: Style; own?: string[]; need?: Array<{ slot: string; qty: number }>; drop?: string[] }
export type UnderstandContext = { products: MerchantProduct[]; shownIds: string[]; cartIds: string[]; mission?: Mission | null }

const CART = "(?:cart|bag|basket)"
const FILLER = new Set("the a an of me some my please product products item items one ones unit units x to in into cart bag basket from for and also too just now it that this your i want need would like".split(" "))
const stem = (w: string) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w)
const tokens = (s: string) => normalize(s).replace(/[^a-z0-9.]+/g, " ").split(" ").filter(Boolean)

/** Money the shopper stated, in cents. "monitor 27 inch" is not a budget. */
export function parseBudgetCents(input: string): number | undefined {
  const text = normalize(input)
  const unit = "(?:\\$\\s*)?(\\d{2,6}(?:\\.\\d{1,2})?)(?![\\d]|\\.\\d)(?!\\s*(?:hz|inch|in\\b|gb|tb|w\\b|mah|k\\b|\\\"))"
  const m =
    text.match(new RegExp(`(?:under|below|less than|up to|at most|no more than|max(?:imum)?(?: of)?|within|around|about|budget(?: is| of| to)?|spend(?:ing)?|for under)\\s*:?\\s*${unit}`)) ??
    text.match(/\$\s*(\d{1,6}(?:\.\d{1,2})?)/) ??
    text.match(/(\d{2,6}(?:\.\d{1,2})?)\s*(?:dollars?|usd|bucks|\$|max\b|budget)/)
  if (!m) return undefined
  const cents = Math.round(Number(m[1]) * 100)
  return cents > 0 && cents <= 100_000_000 ? cents : undefined
}

export function findProducts(query: string, products: MerchantProduct[]): MerchantProduct[] {
  const text = query.toLowerCase().trim()
  const exact = products.filter(p => text === p.name.toLowerCase() || text === p.id.toLowerCase())
  if (exact.length) return exact
  const named = products.filter(p => p.name.length > 4 && text.includes(p.name.toLowerCase()))
  if (named.length) return named
  const slots = findSlots(normalize(query))
  if (slots.length === 1) {
    const inSlot = productsInSlot(slots[0].slot, products)
    const brands = tokens(query).filter(t => inSlot.some(p => p.brand.toLowerCase() === t))
    const rest = tokens(normalize(query).slice(0, slots[0].index) + " " + normalize(query).slice(slots[0].index + slots[0].length))
      .filter(t => !FILLER.has(t) && !brands.includes(t) && !/^(cheapest|best|expensive|premium|top|most|least|new|good|nice|\d+)$/.test(t))
    let matches = brands.length ? inSlot.filter(p => brands.includes(p.brand.toLowerCase())) : inSlot
    if (rest.length) matches = matches.filter(p => { const hay = tokens(`${p.name} ${Object.values(p.specs).join(" ")}`).map(stem); return rest.every(t => hay.includes(stem(t))) })
    return matches
  }
  const terms = tokens(query).filter(w => !FILLER.has(w)).map(stem)
  if (!terms.length) return []
  return products.filter(p => { const hay = new Set(tokens(`${p.name} ${p.brand} ${p.kind} ${p.category}`).map(stem)); return terms.every(t => hay.has(t)) })
}

const ORDINALS: Record<string, number> = { first: 0, second: 1, third: 2, "1st": 0, "2nd": 1, "3rd": 2, last: -1 }
/** "it", "the second one": refers to products the assistant has just shown. */
export function fromShown(query: string, shownIds: string[]): string | null {
  const m = query.toLowerCase().trim().match(/^(?:the\s+)?(it|this|that|first|second|third|1st|2nd|3rd|last)(?:\s+(?:1|one|product|item))?$/)
  if (!m) return null
  if (m[1] in ORDINALS) return shownIds.at(ORDINALS[m[1]]) ?? null
  return shownIds.length === 1 ? shownIds[0] : null
}

/** Splits "2 chargers and a mouse" into phrases with quantities. */
function phrases(object: string): Array<{ query: string; qty: number }> {
  return object
    .split(/\s*(?:,|\band\b|\bplus\b|&|\balong with\b|\bas well as\b)\s*/)
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => {
      const lead = part.match(/^(?:(\d{1,2})\s*(?:x\s+|×\s*|\s))/) 
      const tail = part.match(/(?:\s(?:x|×)\s*(\d{1,2})|\s(\d{1,2})\s*(?:x|×))$/)
      const qty = Number(lead?.[1] ?? tail?.[1] ?? tail?.[2] ?? 1)
      const query = part.replace(lead?.[0] ?? "", "").replace(tail?.[0] ?? "", "").replace(/^(?:a|an|the|some|another|one more)\s+/, "").trim()
      return { query, qty: Math.min(Math.max(qty, 1), 20) }
    })
    .filter(p => p.query)
}

const cheapestFirst = (a: MerchantProduct, b: MerchantProduct) => a.priceCents - b.priceCents || a.id.localeCompare(b.id)

function resolveAdd(object: string, context: UnderstandContext): Intent {
  const items: Item[] = []
  const choose: Extract<Intent, { type: "add" }>["choose"] = []
  const notFound: string[] = []
  const maxCents = parseBudgetCents(object)
  const cleaned = object.replace(/\s*\b(?:under|below|less than|up to|max)\s*\$?\s*\d+(?:\.\d+)?(?:\s*(?:dollars|usd|bucks))?/g, "")
  // A product name can itself contain "and" or a number, so try the whole phrase first.
  const whole = context.products.filter(p => cleaned.includes(p.name.toLowerCase()) && p.name.length > 4)
  const parts = whole.length === 1 && findSlots(cleaned).length <= 1 ? [{ query: whole[0].name.toLowerCase(), qty: phrases(cleaned.replace(whole[0].name.toLowerCase(), "item"))[0]?.qty ?? 1 }] : phrases(cleaned)
  for (const { query, qty } of parts) {
    const shown = fromShown(query, context.shownIds)
    if (shown) { items.push({ productId: shown, qty }); continue }
    let matches = findProducts(query, context.products).filter(isAvailable)
    if (maxCents !== undefined) matches = matches.filter(p => p.priceCents <= maxCents)
    if (!matches.length) { notFound.push(query); continue }
    matches.sort(cheapestFirst)
    if (/\b(cheapest|lowest|budget)\b/.test(query)) items.push({ productId: matches[0].id, qty })
    else if (/\b(most expensive|best|premium|top)\b/.test(query)) items.push({ productId: matches[matches.length - 1].id, qty })
    else if (matches.length === 1) items.push({ productId: matches[0].id, qty })
    else choose.push({ label: query, qty, productIds: matches.slice(0, 3).map(p => p.id) })
  }
  return { type: "add", items, choose, notFound }
}

function resolveRemove(object: string, context: UnderstandContext): Intent {
  const items: Item[] = []
  const notFound: string[] = []
  const pool = context.products.filter(p => context.cartIds.includes(p.id))
  for (const { query, qty } of phrases(object)) {
    const explicit = /^\d/.test(query) || qty > 1
    const shown = fromShown(query, context.cartIds)
    const matches = shown ? pool.filter(p => p.id === shown) : findProducts(query, pool)
    if (!matches.length) notFound.push(query)
    else for (const p of matches) items.push({ productId: p.id, qty: explicit ? qty : 0 }) // 0 = the whole line
  }
  return { type: "remove", items, notFound }
}

function slotsIn(text: string) {
  return findSlots(text).map(s => {
    const before = text.slice(0, s.index).match(/(\d{1,2})\s*(?:x\s*)?(?:new\s+|good\s+|wireless\s+)?$/)
    return { slot: s.slot, qty: before ? Math.min(Number(before[1]), 20) || 1 : 1 }
  })
}

/** Slots the shopper says they already have. */
function ownedSlots(text: string): { owned: string[]; rest: string } {
  const owned: string[] = []
  const rest = text.replace(/\b(?:(?:i )?(?:already )?(?:have|own|got)|i've got|without|except|skip|no need for|don't need|do not need)\b([^.;!?]*?)(?=$|[.;!?]|\bbut\b|\bunder\b|\bbudget\b|\bwith\b|\bi (?:want|need)\b|\bneed\b)/g, (all, object: string) => {
    const slots = findSlots(object)
    if (!slots.length) return all
    owned.push(...slots.map(s => s.slot))
    return " "
  })
  return { owned: [...new Set(owned)], rest: rest.replace(/\s+/g, " ").trim() }
}

/** "I prefer SONORA", "tell me when it gets cheaper", "what do you know about me". */
function memoryIntent(text: string, context: UnderstandContext): Intent | null {
  if (/^(?:what do you (?:know|remember) about me|show (?:me )?(?:my )?(?:memory|preferences|watch ?list|alerts)|what am i watching)$/.test(text)) return { type: "show_memory" }
  const brands = [...new Set(context.products.map(p => p.brand))]
  const named = brands.filter(b => new RegExp(`\\b${b.toLowerCase()}\\b`).test(text))
  if (named.length) {
    if (/^(?:forget|stop (?:avoiding|preferring))\b/.test(text)) return { type: "remember", patch: { forgetBrands: named } }
    if (/\b(?:don't|do not|never) (?:like|want|show|buy)\b|^(?:no|avoid|exclude|skip|i hate|i dislike)\b/.test(text) && !findSlots(text).length) return { type: "remember", patch: { avoid: named } }
    if (/^(?:i (?:prefer|like|love|trust)|prefer|my favou?rite(?: brand)? is)\b/.test(text)) return { type: "remember", patch: { like: named } }
  }
  const stop = text.match(/^(?:stop (?:watching|notifying me about)|unwatch)\s+(.+)$/)
  const watch = stop ?? text.match(/^(?:watch|track|follow)\s+(?:the )?(?:price (?:of|for) )?(.+)$/) ?? text.match(/^(?:notify|tell|alert|ping) me (?:when|if)\s+(.+?)\s+(?:gets? cheaper|is cheaper|drops?(?: in price)?|goes on sale|(?:is )?back(?: in stock)?|restocks?)$/)
  if (watch) {
    const query = watch[1].replace(/\s+(?:price)$/, "")
    const shown = fromShown(query, context.shownIds)
    const matches = shown ? context.products.filter(p => p.id === shown) : findProducts(query, context.products)
    if (matches.length === 1) return { type: "remember", patch: stop ? { unwatch: [matches[0].id] } : { watch: [watchFor(matches[0])] } }
    if (matches.length > 1) return { type: "search", slot: "", productIds: matches.slice(0, 3).map(p => p.id) }
  }
  // A plain statement of ownership, with no goal attached.
  const own = text.match(/^(?:remember (?:that )?)?(?:i (?:already )?(?:have|own|got)|i've got)\s+(.+)$/)
  if (own && !context.mission && !scenarioFor(own[1]) && !/\b(?:need|want|budget|under)\b/.test(own[1])) {
    const slots = findSlots(own[1]).map(s => s.slot)
    if (slots.length) return { type: "remember", patch: { own: slots } }
  }
  return null
}

export function understand(input: string, context: UnderstandContext): Intent | null {
  const text = normalize(input)
    .replace(/[.!?]+$/, "")
    .replace(/^(?:(?:hey|hi|hello|ok|okay|so)[, ]+)*/, "")
    .replace(/^(?:(?:please|pls|can you|could you|would you|will you|kindly|go ahead and|let's|lets)\s+)+/, "")
    .replace(/\s+(?:please|pls|thanks|thank you|for me)$/, "")
    .trim()
  if (!text) return null
  const memory = memoryIntent(text, context)
  if (memory) return memory

  // Questions and negations are conversation, not commands.
  if (/^(?:should|what|why|how|is|are|does|do|which|when|if)\b/.test(text) && !/\b(?:in|my) (?:cart|bag|basket)\b|^what'?s in/.test(text)) return null
  if (/\b(?:don't|do not|never)\s+(?:add|put|remove|buy)\b/.test(text)) return null

  if (new RegExp(`^(?:empty|clear|reset|wipe)\\s+(?:my\\s+|the\\s+)?${CART}$|^(?:remove|delete) (?:everything|all(?: items)?)(?:\\s+(?:from\\s+)?(?:my\\s+|the\\s+)?${CART})?$`).test(text)) return { type: "clear_cart" }
  if (new RegExp(`^(?:review|check(?: over)?|look (?:over|at)|ask about|analy[sz]e)\\s+(?:my\\s+|the\\s+|this\\s+)?${CART}\\b`).test(text)) return { type: "review_cart" }
  if (new RegExp(`^(?:show|open|view|see)\\s+(?:me\\s+)?(?:my\\s+|the\\s+)?${CART}$|^what'?s in (?:my|the) ${CART}$`).test(text)) return { type: "show_cart" }
  if (/^(?:check ?out|proceed to check ?out|pay|place (?:my |the )?order)\b/.test(text)) return { type: "checkout" }

  // "make it 2", "set the charger quantity to 3"
  const setQty = text.match(/^(?:set|change|update|make)\s+(?:the\s+)?(.+?)\s+(?:quantity\s+|qty\s+)?(?:to\s+)?(\d{1,2})$/)
  if (setQty && context.cartIds.length && !/budget/.test(setQty[1])) {
    const pool = context.products.filter(p => context.cartIds.includes(p.id))
    const target = fromShown(setQty[1].replace(/\s+(?:quantity|qty)$/, ""), context.cartIds) ?? findProducts(setQty[1], pool)[0]?.id
    if (target) return { type: "set_qty", productId: target, qty: Math.min(Number(setQty[2]), 20) }
  }

  const budgetCents = parseBudgetCents(text)
  const mission = context.mission

  // Adjustments to the running mission.
  if (mission) {
    const patch: MissionPatch = {}
    if (/^(?:make it |something |go )?(?:cheaper|less expensive|lower (?:the )?(?:price|cost)|save money)(?: option| version| setup| one)?$/.test(text)) patch.style = "saver"
    else if (/^(?:make it |something |go )?(?:better|premium|higher.end|upgrade (?:it|everything))(?: option| version| setup| one)?$/.test(text)) patch.style = "premium"
    else if (/^(?:make it )?balanced$/.test(text)) patch.style = "balanced"
    if (budgetCents !== undefined && /^(?:my |the )?(?:(?:new )?budget|change|set|make|raise|lower|increase|reduce|i can spend|under|actually|now)\b/.test(text) && !findSlots(text).length) patch.budgetCents = budgetCents
    const own = ownedSlots(text)
    if (own.owned.length && !scenarioFor(own.rest) && !findSlots(own.rest).length) patch.own = own.owned
    const planEdit = text.match(/^(add|include|also add|also include|i also need|drop|remove|delete|take out)\s+(.+?)\s+(?:to|from|in|into)\s+(?:the\s+|my\s+)?(?:setup|plan|mission|list)$/) ?? text.match(/^(i also need|also need|also include)\s+(.+)$/)
    if (planEdit) {
      const slots = slotsIn(planEdit[2])
      if (slots.length) {
        if (/drop|remove|delete|take/.test(planEdit[1])) patch.drop = slots.map(s => s.slot)
        else patch.need = slots
      }
    }
    if (Object.keys(patch).length) return { type: "mission_update", patch }
  }

  const change =
    text.match(new RegExp(`^(add|put|throw|toss|drop|insert|buy|order|remove|delete|take|get rid of|ditch)\\s+(.+?)\\s+(?:to|in|into|from|out of|off|on)\\s+(?:my\\s+|the\\s+)?${CART}(?:\\s+.*)?$`)) ??
    text.match(/^(add|buy|order|remove|delete|get rid of|ditch|i'?ll take|i want to buy|grab|gimme|get me|buy me|add me)\s+(.+?)(?:\s+(?:out|off))?$/)
  if (change) {
    const verb = change[1]
    const object = change[2].trim()
    if (/\b(?:setup|plan|mission|list|wishlist|compare|comparison|favou?rites)\b/.test(object)) return null
    return /^(remove|delete|take|get rid of|ditch)$/.test(verb) ? resolveRemove(object, context) : resolveAdd(object, context)
  }
  if (/^compare\b/.test(text)) return null

  // A goal: "desk setup under $1500, I own a monitor", "I need 2 monitors and a keyboard under 700".
  const { owned, rest } = ownedSlots(text)
  const wanted = slotsIn(rest)
  const scenario = scenarioFor(rest)
  const wantsSetup = /\b(?:setup|set up|bundle|kit|build|put together|equip|station|workspace|office)\b/.test(rest)
  if ((scenario && (wantsSetup || budgetCents !== undefined || owned.length)) || (wanted.length >= 2 && /\b(?:need|want|looking|get|buy|build|bundle|setup)\b/.test(rest))) {
    // A named list ("a keyboard and a mouse") is the whole list; a goal gets the scenario around it.
    const onlyWanted = !(scenario && wantsSetup) && wanted.length >= 2
    const next = createMission({ goal: input, scenario: scenario?.id, budgetCents, owned, wanted, onlyWanted, style: /\b(?:cheap|cheapest|saver|budget-friendly|affordable)\b/.test(rest) ? "saver" : /\b(?:premium|best|high.end)\b/.test(rest) ? "premium" : "balanced" })
    if (next) return { type: "mission", mission: next }
  }

  // A single-item search with a clear limit or ranking: "cheapest monitor", "headphones under 100".
  if (wanted.length === 1 && (budgetCents !== undefined || /\b(?:cheapest|most expensive|best|show|find|looking for|i need|i want)\b/.test(rest))) {
    const slot = slotById(wanted[0].slot)!
    let matches = productsInSlot(slot.id, context.products).filter(isAvailable)
    const brands = tokens(rest).filter(t => matches.some(p => p.brand.toLowerCase() === t))
    if (brands.length) matches = matches.filter(p => brands.includes(p.brand.toLowerCase()))
    // Extra requirements ("with 40 hour battery for running") need the live assistant.
    const extra = tokens(rest).filter(t => !FILLER.has(t) && !brands.includes(t) && !slot.words.join(" ").split(" ").includes(stem(t)) && !slot.words.includes(t) && !/^(cheapest|most|expensive|best|show|find|looking|under|below|less|than|up|budget|is|of|a|dollars|usd|bucks|good|\$?\d+)$/.test(t))
    if (extra.length > 1) return null
    if (budgetCents !== undefined) matches = matches.filter(p => p.priceCents <= budgetCents)
    matches.sort(cheapestFirst)
    if (/\b(?:best|most expensive)\b/.test(rest)) matches.reverse()
    return { type: "search", slot: slot.id, productIds: matches.slice(0, 3).map(p => p.id), maxCents: budgetCents }
  }
  return null
}
