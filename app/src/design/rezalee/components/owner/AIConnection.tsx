import { useEffect, useState } from "react"
import { withOperatorToken } from "@/core/operator-auth-client"

type Health = { state: "ready" | "no_key" | "offline" | "not_configured"; providers: string[] }
const text: Record<Health["state"], string> = {
  ready: "Connected. AI Mode and the seller agent can use a language model.",
  no_key: "The AI service is running but has no API key.",
  offline: "The AI service is not answering. Both assistants use built-in rules.",
  not_configured: "The website was started without the AI service. Both assistants use built-in rules.",
}

export default function AIConnection({ operatorToken }: { operatorToken: string }) {
  const [health, setHealth] = useState<Health | null>(null)
  const [result, setResult] = useState("")
  const [busy, setBusy] = useState(false)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let active = true
    fetch("/api/operator/ai-status", { headers: withOperatorToken({}, operatorToken), cache: "no-store" })
      .then(r => (r.ok ? r.json() : null)).then(body => { if (active && body) setHealth(body) }).catch(() => undefined)
    return () => { active = false }
  }, [operatorToken, tick])
  const test = async () => {
    setBusy(true); setResult("")
    const body = await fetch("/api/operator/ai-status", { method: "POST", headers: withOperatorToken({}, operatorToken) }).then(r => r.json()).catch(() => null)
    setResult(body?.message ?? "The test could not run."); setBusy(false)
  }
  return <section className="mb-6 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 text-sm">
    <h2 className="text-lg font-semibold">AI connection</h2>
    <p role="status" className="mt-2">{health ? text[health.state] : "Checking…"}{health?.providers.length ? ` Providers with a key: ${health.providers.join(", ")}.` : ""}</p>
    <ol className="mt-3 list-decimal space-y-1 pl-5 text-[var(--rz-muted)]">
      <li>Once: put your keys in <code>app/.env.local</code>, for example <code>GEMINI_API_KEY=…</code></li>
      <li>Every time: start with <code>npm run dev:all</code> from the project folder.</li>
      <li>If it still fails: <code>npm run doctor</code> or <code>npm run check:ai</code>.</li>
    </ol>
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => setTick(t => t + 1)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3">Check again</button>
      <button type="button" disabled={busy} onClick={() => void test()} className="min-h-10 rounded-lg bg-[var(--rz-orange-action)] px-3 font-semibold text-[var(--rz-bg)] disabled:opacity-40">{busy ? "Testing…" : "Send a test question"}</button>
      {result && <span role="status">{result}</span>}
    </div>
  </section>
}
