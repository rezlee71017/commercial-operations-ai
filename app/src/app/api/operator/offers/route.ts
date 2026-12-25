import { NextResponse } from "next/server"
import { z } from "zod"
import { badRequest, serverError } from "@/api/http"
import { requireOperator } from "@/api/operator-auth"
import { getDb } from "@/db/client"
import { addSampleSignals, decideOffer, sellerDemand } from "@/db/offers"
import { products } from "@/design/rezalee/data/demo"

export const dynamic = "force-dynamic"

const kinds = new Map(products.map(p => [p.id, p.kind]))
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sample") }).strict(),
  z.object({
    action: z.enum(["approve", "reject", "withdraw"]),
    name: z.string().min(1).max(120),
    items: z.array(z.object({ productId: z.string().max(40), qty: z.number().int().min(1).max(10) }).strict()).min(1).max(6),
    discountPct: z.number().min(0).max(90),
  }).strict(),
])

export async function GET(req: Request) {
  const denied = requireOperator(req)
  if (denied) return denied
  try {
    return NextResponse.json(await sellerDemand(await getDb(), kinds))
  } catch (error) {
    return serverError(error)
  }
}

export async function POST(req: Request) {
  const denied = requireOperator(req)
  if (denied) return denied
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return badRequest("Invalid offer decision.")
  try {
    const db = await getDb()
    if (parsed.data.action === "sample") return NextResponse.json({ added: await addSampleSignals(db, products) })
    const result = await decideOffer(db, parsed.data)
    return result.ok ? NextResponse.json(result) : NextResponse.json({ error: result.message }, { status: 409 })
  } catch (error) {
    return serverError(error)
  }
}
