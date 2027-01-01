import { NextResponse } from "next/server"
import { z } from "zod"
import { badRequest, serverError } from "@/api/http"
import { promotionResults } from "@/core/campaigns"
import { requireOperator } from "@/api/operator-auth"
import { getDb } from "@/db/client"
import { createPromotion, decidePromotion, listPromotions, promotionSales } from "@/db/promotions"

export const dynamic = "force-dynamic"

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    name: z.string().trim().min(2).max(120),
    productIds: z.array(z.string().min(1).max(64)).min(1).max(50),
    discountPct: z.number().int().min(1).max(90),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
  }).strict(),
  z.object({ action: z.enum(["approve", "reject", "withdraw"]), id: z.string().min(1).max(100) }).strict(),
])

export async function GET(req: Request) {
  const denied = requireOperator(req)
  if (denied) return denied
  try {
    const db = await getDb()
    const [promotions, sales] = await Promise.all([listPromotions(db), promotionSales(db)])
    return NextResponse.json({ promotions, results: promotionResults(promotions, sales, new Date()) })
  } catch (error) {
    return serverError(error)
  }
}

export async function POST(req: Request) {
  const denied = requireOperator(req)
  if (denied) return denied
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return badRequest("Invalid promotion request.")
  try {
    const db = await getDb()
    const body = parsed.data
    const result = body.action === "create"
      ? await createPromotion(db, { name: body.name, productIds: body.productIds, discountPct: body.discountPct, startsAt: new Date(body.startsAt), endsAt: new Date(body.endsAt) })
      : await decidePromotion(db, body.id, body.action)
    return result.ok ? NextResponse.json(result) : NextResponse.json({ error: result.message }, { status: 409 })
  } catch (error) {
    return serverError(error)
  }
}
