// Runs the classifier trained by ai-service/intent/train.py. It runs in the browser: no key, no network.
import raw from "./intent-model.json"
import type { ChatAction, ActionContext } from "./chat-actions"
import { findProducts, parseBudgetCents } from "./understand"
import { createMission, scenarioFor } from "./mission"

export type IntentLabel = "show_cart" | "review_cart" | "checkout" | "build_setup" | "find_product" | "watch" | "show_memory"
const model = raw as { labels: string[]; vocab: string[]; idf: number[]; weights: number[][]; bias: number[]; parity: { text: string; probabilities: number[] } }
const index = new Map(model.vocab.map((gram, i) => [gram, i]))
export const MIN_CONFIDENCE = 0.6

// Must stay identical to analyze() in train.py.
function features(text: string): string[] {
  const words = text.toLowerCase().match(/[a-z0-9]+/g) ?? []
  const grams = words.map(w => `w:${w}`)
  for (let i = 0; i + 1 < words.length; i++) grams.push(`b:${words[i]} ${words[i + 1]}`)
  for (const w of words) {
    const padded = ` ${w} `
    for (let i = 0; i + 2 < padded.length; i++) grams.push(`c:${padded.slice(i, i + 3)}`)
  }
  return grams
}

export function probabilities(text: string): number[] {
  const counts = new Map<number, number>()
  for (const gram of features(text)) {
    const i = index.get(gram)
    if (i !== undefined) counts.set(i, (counts.get(i) ?? 0) + 1)
  }
  const values = [...counts].map(([i, n]) => [i, n * model.idf[i]] as const)
  const norm = Math.hypot(...values.map(([, v]) => v)) || 1
  const scores = model.weights.map((row, k) => values.reduce((sum, [i, v]) => sum + row[i] * (v / norm), model.bias[k]))
  const max = Math.max(...scores)
  const exp = scores.map(s => Math.exp(s - max))
  const total = exp.reduce((a, b) => a + b, 0)
  return exp.map(v => v / total)
}

export function classifyIntent(text: string): { label: IntentLabel; confidence: number } {
  const p = probabilities(text)
  const best = p.indexOf(Math.max(...p))
  return { label: model.labels[best] as IntentLabel, confidence: p[best] }
}

/** Used only after the exact command rules fail. Never changes the cart or prices by itself. */
export function modelAction(text: string, context: ActionContext): { action: ChatAction; confidence: number } | null {
  const { label, confidence } = classifyIntent(text)
  if (confidence < MIN_CONFIDENCE) return null
  // Checkout only when the shopper says so; long or analytical requests belong to the assistant, not a command.
  if (label === "checkout" && !/\b(check ?out|pay|place (my |the )?order)\b/i.test(text)) return null
  if (label !== "find_product" && label !== "build_setup" && (text.trim().split(/\s+/).length > 10 || /\b(analy[sz]e|why|compare|recommend|advice)\b/i.test(text))) return null
  let action: ChatAction | null = null
  if (label === "show_cart" || label === "review_cart" || label === "checkout" || label === "show_memory") action = { type: label }
  else if (label === "find_product") {
    const found = findProducts(text, context.products)
    if (found.length) action = { type: "search", slot: "", productIds: found.sort((a, b) => a.priceCents - b.priceCents).slice(0, 3).map(p => p.id) }
  } else if (label === "build_setup") {
    const scenario = scenarioFor(text.toLowerCase())
    const mission = scenario ? createMission({ goal: text, scenario: scenario.id, budgetCents: parseBudgetCents(text) }) : null
    if (mission) action = { type: "mission", mission }
  }
  return action ? { action, confidence } : null
}
