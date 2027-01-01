import { NextResponse } from "next/server"
import { z } from "zod"
import { badRequest, serverError } from "@/api/http"
import { requireOperator } from "@/api/operator-auth"
import { clientKey, createRateLimiter } from "@/api/rate-limit"
import { askSellerAgent, serviceChat } from "@/core/seller-agent"
import { getDb } from "@/db/client"
import { auditLog } from "@/db/schema"
import { sellerSnapshot } from "@/db/seller-snapshot"

export const dynamic = "force-dynamic"

const Body = z.object({ question: z.string().trim().min(2).max(500) }).strict()
const allow = createRateLimiter(20, 60_000)

export async function POST(req: Request) {
  const denied = requireOperator(req)
  if (denied) return denied
  if (!allow(clientKey(req))) return NextResponse.json({ error: "Too many questions. Please wait a minute." }, { status: 429 })
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return badRequest("Ask a question of 2 to 500 characters.")
  try {
    const db = await getDb()
    const answer = await askSellerAgent(parsed.data.question, await sellerSnapshot(db), serviceChat())
    // The question is not stored: free text can hold personal data.
    await db.insert(auditLog).values({ actor: "system", action: "seller_agent.answer", entityType: "agent", entityId: "seller", data: { mode: answer.mode, tools: answer.results.map(r => r.tool), note: answer.note ?? null } })
    return NextResponse.json(answer)
  } catch (error) {
    return serverError(error)
  }
}
