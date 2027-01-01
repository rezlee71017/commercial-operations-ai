import { NextResponse } from "next/server"
import { requireOperator } from "@/api/operator-auth"
import { serviceChat } from "@/core/seller-agent"

export const dynamic = "force-dynamic"

// Says whether the AI service is reachable and which providers have a key. Never returns keys.
async function health() {
  const base = process.env.AI_SERVICE_URL?.trim().replace(/\/+$/, "")
  if (!base) return { state: "not_configured" as const, providers: [] as string[] }
  try {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(2500), cache: "no-store" })
    const body = (await res.json()) as { providers?: unknown }
    const providers = Array.isArray(body.providers) ? body.providers.filter((p): p is string => typeof p === "string" && p !== "local-nlu") : []
    return { state: !res.ok ? "offline" as const : providers.length ? "ready" as const : "no_key" as const, providers }
  } catch {
    return { state: "offline" as const, providers: [] as string[] }
  }
}

export async function GET(req: Request) {
  return requireOperator(req) ?? NextResponse.json(await health(), { headers: { "Cache-Control": "no-store" } })
}

// One real, tiny model call, made only when the seller presses the button.
export async function POST(req: Request) {
  const denied = requireOperator(req)
  if (denied) return denied
  const chat = serviceChat()
  if (!chat) return NextResponse.json({ ok: false, message: "The AI service address is not set. Start with: npm run dev:all" })
  try {
    await chat({ messages: [{ role: "user", content: "Reply with the word ready." }] } as Parameters<typeof chat>[0])
    return NextResponse.json({ ok: true, message: "A model answered." })
  } catch (error) {
    return NextResponse.json({ ok: false, message: `The model call failed (${error instanceof Error ? error.message : "unknown error"}). Run npm run check:ai to see why.` })
  }
}
