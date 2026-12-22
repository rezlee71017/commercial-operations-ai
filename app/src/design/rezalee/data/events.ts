export type UIEventType = "view" | "search" | "no_result" | "add_to_cart" | "compare" | "bundle" | "checkout" | "ai_query"
export type UIEvent = { id: string; type: UIEventType; productId?: string; query?: string; sessionId: string; at: string; isSynthetic: false }
const STORAGE_KEY = "rezalee.data.v1.events"
const events: UIEvent[] = []
const sessionId = `session-${Date.now()}`
let sequence = 0

function readStored(): UIEvent[] {
  if (typeof window === "undefined") return []
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as { version?: number; items?: unknown } | null
    if (parsed?.version !== 1 || !Array.isArray(parsed.items)) return []
    return parsed.items.filter((item): item is UIEvent => Boolean(item && typeof item === "object" && "id" in item && "type" in item && "at" in item))
  } catch { return [] }
}

function persist(items: UIEvent[]) {
  if (typeof window === "undefined") return
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, items: items.slice(-5000) })) } catch { /* local event tracking must never block shopping */ }
}

export function trackEvent(event: { type: UIEventType | "view_product" | "ask" | "no_match"; productId?: string; query?: string }) {
  const type: UIEventType = event.type === "view_product" ? "view" : event.type === "ask" ? "ai_query" : event.type === "no_match" ? "no_result" : event.type
  const record: UIEvent = { ...event, type, id: `evt-${Date.now()}-${++sequence}`, sessionId, at: new Date().toISOString(), isSynthetic: false }
  events.push(record)
  persist([...readStored(), record])
  // Anonymous copy for the seller's demand view; shopping never waits for it or fails because of it.
  if (typeof window !== "undefined" && process.env.NODE_ENV !== "test") {
    void fetch("/api/events", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, productId: record.productId, query: record.query?.slice(0, 200), sessionId }) }).catch(() => undefined)
  }
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") window.dispatchEvent(new CustomEvent("rezalee:events-updated"))
}

export function getTrackedEvents(): UIEvent[] {
  const stored = readStored()
  const seen = new Set(stored.map(event => event.id))
  return [...stored, ...events.filter(event => !seen.has(event.id))]
}

export function clearTrackedEvents() {
  events.length = 0
  if (typeof window !== "undefined") {
    try { window.localStorage.removeItem(STORAGE_KEY) } catch { /* ignore storage policy */ }
  }
}
