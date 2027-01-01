import { NextResponse } from "next/server"
import { z } from "zod"
import { badRequest, serverError } from "@/api/http"
import { requireOperator } from "@/api/operator-auth"
import { getDb } from "@/db/client"
import { proposeSellerBundle } from "@/db/seller-proposals"

export const dynamic = "force-dynamic"

const Body = z.object({ name: z.string().trim().min(2).max(120), productIds: z.array(z.string().max(40)).min(2).max(4) }).strict()

export async function POST(req: Request) {
  const denied = requireOperator(req)
  if (denied) return denied
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return badRequest("Send a name and two to four products.")
  try {
    const result = await proposeSellerBundle(await getDb(), parsed.data)
    return result.ok ? NextResponse.json(result) : NextResponse.json({ error: result.message }, { status: 409 })
  } catch (error) {
    return serverError(error)
  }
}
