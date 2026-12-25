import type { MerchantProduct } from "../types"
import { normalize } from "./taxonomy"
import { findProducts } from "./understand"

/** Product questions answered from recorded catalog fields, so they work without a model. */
export type Answer = { text: string; productIds?: string[]; comparisonIds?: string[] }
const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`

const ATTRIBUTES: Array<[RegExp, RegExp, string]> = [
  [/battery|charge last|hours/, /battery|playback|capacity/i, "battery"],
  [/weigh|heavy|light(?:er|est)?\b|portable/, /weight/i, "weight"],
  [/noise|anc\b/, /noise/i, "noise cancellation"],
  [/connect|bluetooth|wireless|port|usb|hdmi/, /connect|port|wireless|interface/i, "connections"],
  [/refresh|hz\b/, /refresh/i, "refresh rate"],
  [/resolution|4k|1080/, /resolution/i, "resolution"],
  [/screen|size|inch|big/, /display|size|screen/i, "size"],
  [/mic|microphone/, /mic/i, "microphone"],
]
const USES: Array<[RegExp, string, Array<[RegExp, "high" | "low" | "has"]>]> = [
  [/travel|commut|flight|carry/, "travel", [[/weight/i, "low"], [/battery|playback/i, "high"], [/noise/i, "has"]]],
  [/gam(e|ing)/, "gaming", [[/refresh/i, "high"], [/latency|response/i, "low"]]],
  [/calls?|meeting|zoom/, "calls", [[/mic/i, "has"], [/noise/i, "has"], [/multipoint/i, "has"]]],
  [/study|work|office|all day/, "long working days", [[/battery|playback/i, "high"], [/weight/i, "low"]]],
]
const spec = (p: MerchantProduct, key: RegExp) => Object.entries(p.specs).find(([k]) => key.test(k))
const num = (value: string) => Number(value.replace(/,/g, "").match(/\d+(\.\d+)?/)?.[0] ?? NaN)

function subjects(text: string, products: MerchantProduct[], contextIds: string[]): MerchantProduct[] {
  const named = products.filter(p => p.name.length > 4 && text.includes(p.name.toLowerCase()))
  if (named.length) return named.slice(0, 4)
  if (/\b(it|this|these|them|those|which|one|ones)\b/.test(text)) return contextIds.flatMap(id => products.filter(p => p.id === id)).slice(0, 4)
  const byKind = findProducts(text.replace(/^.*\b(?:the|this|a|an)\b/, ""), products)
  return byKind.length === 1 ? byKind : []
}

export function answerQuestion(input: string, products: MerchantProduct[], contextIds: string[]): Answer | null {
  const text = normalize(input).replace(/[?.!]+$/, "")
  if (!/^(what|which|how|does|do|is|are|can|will|why|difference|tell me)\b|\bdifference between\b|\?$/.test(`${text}${input.trim().endsWith("?") ? "?" : ""}`)) return null
  const items = subjects(text, products, contextIds)
  if (!items.length) return null
  const ids = items.map(p => p.id)

  if (/compatible|work with|works with|fit with/.test(text) && items.length >= 2) {
    const [a, b] = items
    const state = a.compatibility?.[b.id] ?? b.compatibility?.[a.id] ?? "unknown"
    return { productIds: [a.id, b.id], text: state === "confirmed" ? `Yes. The catalog records ${a.name} and ${b.name} as compatible.` : state === "conflict" ? `No. The catalog records a conflict between ${a.name} and ${b.name}.` : `I don't know. The catalog has no compatibility record for ${a.name} with ${b.name}, so check the connectors before buying.` }
  }
  if (/difference|differ|versus|\bvs\b/.test(text) && items.length >= 2) return { comparisonIds: ids, text: "Here are the recorded differences. Rows that differ are in bold." }

  const use = USES.find(([pattern]) => pattern.test(text))
  if (use && items.length >= 2) {
    const [, label, rules] = use
    const scores = new Map(ids.map(id => [id, 0]))
    const facts: string[] = []
    for (const [key, direction] of rules) {
      const values = items.map(p => ({ p, value: spec(p, key)?.[1] })).filter(v => v.value !== undefined)
      if (!values.length) continue
      if (direction === "has") {
        for (const v of values) if (!/^(no|none)\b/i.test(v.value!)) { scores.set(v.p.id, scores.get(v.p.id)! + 1); facts.push(`${v.p.name}: ${v.value}`) }
      } else {
        const ranked = values.filter(v => Number.isFinite(num(v.value!))).sort((a, b) => (direction === "high" ? -1 : 1) * (num(a.value!) - num(b.value!)))
        if (ranked.length > 1 && num(ranked[0].value!) !== num(ranked[1].value!)) { scores.set(ranked[0].p.id, scores.get(ranked[0].p.id)! + 1); facts.push(`${ranked[0].p.name} has the ${direction === "high" ? "highest" : "lowest"} ${spec(ranked[0].p, key)![0].toLowerCase()} (${ranked[0].value})`) }
      }
    }
    const best = [...scores].sort((a, b) => b[1] - a[1])
    if (!facts.length || best[0][1] === best[1][1]) return { comparisonIds: ids, text: `The recorded specifications do not clearly favour one of these for ${label}. Compare them below.` }
    const winner = items.find(p => p.id === best[0][0])!
    return { productIds: [winner.id], text: `For ${label} I would pick ${winner.name} (${money(winner.priceCents)}). ${facts.slice(0, 3).join(". ")}. This is based only on the listed specifications.` }
  }

  if (/cheap|price|cost|how much|expensive/.test(text)) {
    const sorted = [...items].sort((a, b) => a.priceCents - b.priceCents)
    return { productIds: ids, text: sorted.map(p => `${p.name}: ${money(p.priceCents)}`).join("\n") }
  }
  const attribute = ATTRIBUTES.find(([pattern]) => pattern.test(text))
  if (attribute) {
    const [, key, label] = attribute
    return { productIds: ids, text: items.map(p => { const found = spec(p, key); return found ? `${p.name}: ${found[0].toLowerCase()} is ${found[1]}.` : `${p.name}: the catalog does not record its ${label}.` }).join("\n") }
  }
  if (/downside|drawback|weakness|limitation|bad|trade.?off/.test(text)) return { productIds: ids, text: items.map(p => `${p.name}: ${p.limitation}.`).join("\n") }
  if (/^why\b|good|worth|tell me about/.test(text) && items.length === 1) {
    const p = items[0]
    return { productIds: ids, text: `${p.name} (${money(p.priceCents)}). Strengths: ${p.strengths.slice(0, 3).join("; ")}. Trade-off: ${p.limitation}.` }
  }
  return null
}
