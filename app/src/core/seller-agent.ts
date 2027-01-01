/**
 * Seller Intelligence Agent. It reads through typed tools and proposes; it has no way to write.
 * With a language model configured, the model picks tools and writes a short answer. The answer is
 * shown only if every figure in it appears in the tool results. Without a model, keyword rules pick the tools.
 */
import { runSellerTool, sellerTools, type SellerSnapshot, type ToolName, type ToolResult } from "./seller-tools"

export type AgentAnswer = { answer: string; mode: "model" | "rules"; results: ToolResult[]; note?: string }
type ToolCall = { id: string; name: string; args: Record<string, unknown> }
type Message = { role: "user" | "assistant" | "tool"; content?: string; tool_calls?: ToolCall[]; tool_call_id?: string; name?: string; provider_data?: unknown }
export type ModelReply = { text?: string | null; tool_calls?: ToolCall[]; provider_data?: unknown }
export type Chat = (request: { system: string; messages: Message[]; tools: Array<{ name: string; description: string; parameters: Record<string, unknown> }> }) => Promise<ModelReply>

const routes: Array<[RegExp, ToolName, Record<string, unknown>?]> = [
  [/promot|discount|clearance|on sale|markdown/i, "promotion_candidates"],
  [/bundle|together|\bpack|\bkit\b|cross.?sell/i, "bundle_candidates"],
  [/stock|inventory|run(ning)? out|reorder|sold out/i, "stock_risk"],
  [/customer|segment|loyal|churn|at.?risk|lapsed|win.?back/i, "customer_segments"],
  [/demand|looking for|no result|missing|gap|unmet/i, "demand_signals"],
  [/rule|margin|policy|allowed|blocked/i, "store_rules"],
  [/slow|not selling|worst|dead stock/i, "product_performance", { sort: "slowest" }],
  [/best|\btop\b|popular/i, "product_performance", { sort: "best" }],
  [/sales|revenue|orders|how .*(doing|going)|performance|summary/i, "sales_overview"],
]

export function routeQuestion(question: string): Array<{ name: ToolName; args: Record<string, unknown> }> {
  const period = /(\d{1,3})\s*days?/i.exec(question)
  const days = period ? Math.min(180, Math.max(7, Number(period[1]))) : /\bweek\b/i.test(question) && !/next week/i.test(question) ? 7 : undefined
  const pct = /(\d{1,2})\s*%/.exec(question)
  const seen = new Set<ToolName>()
  return routes.flatMap(([pattern, name, args]) => {
    if (!pattern.test(question) || seen.has(name)) return []
    seen.add(name)
    return [{ name, args: { ...args, ...(days ? { days } : {}), ...(pct && name === "promotion_candidates" ? { discountPct: Math.max(5, Number(pct[1])) } : {}) } }]
  }).slice(0, 3)
}

const HELP = "I can answer questions about sales, best and slow products, stock risk, what to promote, bundle ideas, unmet demand, customer segments and your store rules. Ask in English, for example: Which products should I promote next week?"

export function answerWithRules(question: string, snapshot: SellerSnapshot): AgentAnswer {
  const results = routeQuestion(question).flatMap(call => runSellerTool(snapshot, call.name, call.args) ?? [])
  return { mode: "rules", results, answer: results.length ? results.map(r => r.summary).join(" ") : HELP }
}

const forModel = (r: ToolResult) => {
  const keep = (row: string[]) => row.filter((_, i) => !r.private?.includes(i))
  return JSON.stringify({ title: r.title, summary: r.summary, columns: keep(r.columns), rows: r.rows.map(keep), notes: r.notes })
}
const figures = (text: string) => (text.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? []).map(n => String(Number(n.replaceAll(",", ""))))

/** Every figure of the answer must appear in the data or the question. Small counts (up to 10) are free. */
export function isGrounded(answer: string, sources: string[]): boolean {
  const known = new Set(sources.flatMap(figures))
  return figures(answer).every(n => known.has(n) || (Number.isInteger(Number(n)) && Number(n) <= 10))
}

const SYSTEM = "You are the Seller Intelligence Agent of an online electronics store. Answer only from tool results: call the tools you need first. Never invent or calculate figures; copy them exactly as written. You cannot change anything: proposals are sent by the seller and approved by the seller. Say when data is sample or simulated. Answer in plain English in under 120 words."

export async function askSellerAgent(question: string, snapshot: SellerSnapshot, chat?: Chat): Promise<AgentAnswer> {
  if (!chat) return answerWithRules(question, snapshot)
  const fallback = (note: string) => ({ ...answerWithRules(question, snapshot), note })
  const tools = Object.entries(sellerTools).map(([name, tool]) => ({ name, description: tool.description, parameters: tool.parameters }))
  const messages: Message[] = [{ role: "user", content: question }]
  const results: ToolResult[] = []
  try {
    for (let step = 0; step < 4; step++) {
      const reply = await chat({ system: SYSTEM, messages, tools })
      if (!reply.tool_calls?.length) {
        const text = reply.text?.trim()
        if (!text || !results.length) return fallback("The model did not use the store data, so the rule-based answer is shown.")
        if (!isGrounded(text, [question, ...results.map(forModel)])) return fallback("The model's answer contained a figure that is not in the data, so it was discarded.")
        return { mode: "model", results, answer: text }
      }
      messages.push({ role: "assistant", content: reply.text ?? undefined, tool_calls: reply.tool_calls, ...(reply.provider_data ? { provider_data: reply.provider_data } : {}) })
      for (const call of reply.tool_calls.slice(0, 4)) {
        const out = runSellerTool(snapshot, call.name, call.args)
        if (out && !results.some(r => r.title === out.title)) results.push(out)
        messages.push({ role: "tool", tool_call_id: call.id, name: call.name, content: out ? forModel(out) : "Unknown tool or invalid arguments." })
      }
    }
    return fallback("The model did not finish within the step limit.")
  } catch {
    return fallback("The language model is not available, so the rule-based answer is shown.")
  }
}

/** The Python service owns the provider keys; this only forwards the conversation to it. */
export function serviceChat(env: Record<string, string | undefined> = process.env, fetchFn: typeof fetch = fetch): Chat | undefined {
  const base = env.AI_SERVICE_URL?.trim().replace(/\/+$/, "")
  if (!base) return undefined
  return async request => {
    const response = await fetchFn(`${base}/v1/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(env.AI_SERVICE_TOKEN ? { "X-Internal-Token": env.AI_SERVICE_TOKEN } : {}) },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(20_000),
    })
    if (!response.ok) throw new Error(`AI service ${response.status}`)
    return (await response.json()) as ModelReply
  }
}
