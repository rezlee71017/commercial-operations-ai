import type { UIEvent } from "./events"

export type EventSummary = {
  eventCount: number
  sessionCount: number
  funnel: Array<{ stage: "view"|"add_to_cart"|"checkout"; sessions: number; conversionPct: number|null }>
  noResultQueries: Array<{ query: string; count: number }>
  heatmap: number[][]
}

export function summarizeEvents(events: UIEvent[]): EventSummary {
  const valid = events.filter(event => event.isSynthetic === false && Number.isFinite(Date.parse(event.at)) && typeof event.sessionId === "string")
  const sessions = new Map<string, Set<UIEvent["type"]>>()
  for (const event of valid) {
    const stages = sessions.get(event.sessionId) ?? new Set<UIEvent["type"]>()
    stages.add(event.type); sessions.set(event.sessionId, stages)
  }
  const sessionCount = sessions.size
  const stages = ["view", "add_to_cart", "checkout"] as const
  const funnel = stages.map(stage => {
    const count = [...sessions.values()].filter(items => items.has(stage)).length
    return { stage, sessions: count, conversionPct: stage === "view" || sessionCount === 0 ? null : Math.round(count / Math.max(1, [...sessions.values()].filter(items => items.has("view")).length) * 1000) / 10 }
  })
  const demand = new Map<string, number>()
  for (const event of valid) if (event.type === "no_result" && event.query?.trim()) {
    const query = event.query.trim().toLowerCase()
    demand.set(query, (demand.get(query) ?? 0) + 1)
  }
  const heatmap = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0))
  for (const event of valid) {
    const date = new Date(event.at)
    heatmap[date.getDay()][date.getHours()]++
  }
  return { eventCount: valid.length, sessionCount, funnel, noResultQueries: [...demand].map(([query,count])=>({query,count})).sort((a,b)=>b.count-a.count).slice(0,10), heatmap }
}
