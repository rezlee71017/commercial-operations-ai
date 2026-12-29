import { NextResponse } from "next/server"
import { getDb } from "@/db/client"
import { loadCatalog } from "@/db/repo"

export const dynamic = "force-dynamic"

// For hosting health checks. Reports only up or down: no versions, settings or error details.
export async function GET() {
  const headers = { "Cache-Control": "no-store" }
  try {
    const products = (await loadCatalog(await getDb())).length
    return NextResponse.json({ status: "ok", products }, { headers })
  } catch (error) {
    console.error("health check failed", error)
    return NextResponse.json({ status: "unavailable" }, { status: 503, headers })
  }
}
