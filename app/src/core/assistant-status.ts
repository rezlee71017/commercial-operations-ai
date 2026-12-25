export type AssistantServiceStatus = "online" | "offline" | "not_configured"

export async function checkAssistantService(
  env: Record<string, string | undefined> = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<AssistantServiceStatus> {
  const base = env.AI_SERVICE_URL?.trim().replace(/\/+$/, "")
  if (!base) return "not_configured"
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2500)
  try {
    const response = await fetchFn(`${base}/health`, {
      method: "GET",
      headers: env.AI_SERVICE_TOKEN ? { "X-Internal-Token": env.AI_SERVICE_TOKEN } : {},
      signal: controller.signal,
      cache: "no-store",
    })
    if (!response.ok) return "offline"
    const body: unknown = await response.json().catch(() => null)
    return typeof body === "object" && body !== null && "status" in body && body.status === "ok" &&
      "providers" in body && Array.isArray(body.providers) && body.providers.some(provider => typeof provider === "string" && provider !== "local-nlu")
      ? "online"
      : "offline"
  } catch {
    return "offline"
  } finally {
    clearTimeout(timer)
  }
}
