import { NextResponse } from "next/server"
import { serverError } from "@/api/http"
import { getDb } from "@/db/client"
import { liveOffers } from "@/db/offers"

export const dynamic = "force-dynamic"

// Public: offers a seller approved. No cost or margin.
export async function GET() {
  try {
    return NextResponse.json(await liveOffers(await getDb()), { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    return serverError(error)
  }
}
