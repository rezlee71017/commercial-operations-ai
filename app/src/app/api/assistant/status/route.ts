import { NextResponse } from "next/server"
import { checkAssistantService } from "@/core/assistant-status"

export const dynamic = "force-dynamic"

export async function GET() {
  const status = await checkAssistantService()
  return NextResponse.json({ status }, { headers: { "Cache-Control": "no-store" } })
}
