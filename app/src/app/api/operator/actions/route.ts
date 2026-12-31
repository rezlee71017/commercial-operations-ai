import { NextResponse } from "next/server"
import { z } from "zod"
import { badRequest, serverError } from "@/api/http"
import { requireOperator } from "@/api/operator-auth"
import { decideAction, openActions } from "@/db/actions"
import { getDb } from "@/db/client"

export const dynamic = "force-dynamic"

const Body = z.object({ id: z.string().min(1).max(80), decision: z.enum(["approve", "reject"]) }).strict()

export async function GET(req: Request) {
  const denied = requireOperator(req)
  if (denied) return denied
  try {
    return NextResponse.json(await openActions(await getDb()))
  } catch (error) {
    return serverError(error)
  }
}

export async function POST(req: Request) {
  const denied = requireOperator(req)
  if (denied) return denied
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return badRequest("Send an action id and approve or reject.")
  try {
    const result = await decideAction(await getDb(), parsed.data.id, parsed.data.decision)
    return result.ok ? NextResponse.json(result) : NextResponse.json({ error: result.message }, { status: 409 })
  } catch (error) {
    return serverError(error)
  }
}
