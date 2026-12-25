// Why is the live assistant off? Prints the reason and never prints a key.
//   npm run doctor          (while "npm run dev:all" is running in another window)
const base = process.env.AI_SERVICE_URL ?? "http://127.0.0.1:8000"
const say = (ok, text) => console.log(`${ok ? "OK  " : "FIX "} ${text}`)
try {
  const health = await (await fetch(`${base}/health`, { signal: AbortSignal.timeout(5000) })).json()
  say(true, "AI service is running")
  const providers = health.providers.filter(p => p !== "local-nlu")
  say(providers.length > 0, providers.length ? `Model providers with a key: ${providers.join(", ")}` : "No API key found. Add GEMINI_API_KEY=... to app/.env.local and restart.")
  if (providers.length) {
    const res = await fetch(`${base}/v1/chat`, { method: "POST", headers: { "Content-Type": "application/json", ...(process.env.AI_SERVICE_TOKEN ? { "X-Internal-Token": process.env.AI_SERVICE_TOKEN } : {}) }, body: JSON.stringify({ messages: [{ role: "user", content: "Reply with the word ready." }] }), signal: AbortSignal.timeout(45000) })
    const body = await res.json().catch(() => ({}))
    say(res.ok, res.ok ? "The model answered." : `The model call failed (${res.status}): ${body.error ?? ""} ${body.message ?? body.detail ?? ""}`)
  }
} catch {
  say(false, `AI service is not reachable at ${base}. Start everything with: npm run dev:all`)
}
