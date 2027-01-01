import { eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireOperator } from "@/api/operator-auth"
import { badRequest, serverError } from "@/api/http"
import { getDb } from "@/db/client"
import { policies } from "@/db/schema"

export const dynamic = "force-dynamic"
const KEY = "crm:notes"

const Note = z.object({
  customerId: z.string().regex(/^C-\d{3,6}$/),
  note: z.string().max(1000),
  followUpOn: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  done: z.boolean(),
}).strict()
export type CrmNote = z.infer<typeof Note>

export async function GET(req: Request) {
  const denied = requireOperator(req)
  if (denied) return denied
  try {
    const [row] = await (await getDb()).select().from(policies).where(eq(policies.key, KEY))
    return NextResponse.json({ notes: row?.value ?? {} })
  } catch (error) {
    return serverError(error)
  }
}

// Saves one customer's note and follow-up date. An empty note without a date removes the entry.
export async function PUT(req: Request) {
  const denied = requireOperator(req)
  if (denied) return denied
  try {
    const parsed = Note.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return badRequest("Provide a customer id, a note of at most 1000 characters and an optional date.")
    const db = await getDb()
    const notes = await db.transaction(async tx => {
      const [row] = await tx.select().from(policies).where(eq(policies.key, KEY)).for("update")
      const next = { ...((row?.value ?? {}) as Record<string, CrmNote>) }
      if (!parsed.data.note.trim() && !parsed.data.followUpOn) delete next[parsed.data.customerId]
      else next[parsed.data.customerId] = parsed.data
      await tx.insert(policies).values({ key: KEY, value: next }).onConflictDoUpdate({ target: policies.key, set: { value: next, updatedAt: new Date() } })
      return next
    })
    return NextResponse.json({ notes })
  } catch (error) {
    return serverError(error)
  }
}
