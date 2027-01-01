import { NextResponse } from "next/server"
import { requireOperator } from "@/api/operator-auth"
import { serverError } from "@/api/http"
import { stockOutlook } from "@/core/stock-outlook"
import { getDb } from "@/db/client"
import { promotionSales } from "@/db/promotions"
import { loadCatalog } from "@/db/repo"

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const denied = requireOperator(req)
  if (denied) return denied
  try {
    const db = await getDb()
    const [catalog, sales] = await Promise.all([loadCatalog(db), promotionSales(db)])
    return NextResponse.json(stockOutlook(catalog, sales))
  } catch (error) {
    return serverError(error)
  }
}
