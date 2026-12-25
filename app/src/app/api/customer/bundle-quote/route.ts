import { NextResponse } from "next/server"
import { badRequest, serverError } from "@/api/http"
import { clientKey, createRateLimiter } from "@/api/rate-limit"
import { CustomerQuoteInput, buildCustomerQuote } from "@/core/customer-quote"
import { getDb } from "@/db/client"
import { liveOffers } from "@/db/offers"
import { loadCatalog, loadRules } from "@/db/repo"

export const dynamic = "force-dynamic"
const allow = createRateLimiter(30, 60_000)

export async function POST(req: Request) {
  try {
    if (!allow(clientKey(req))) return NextResponse.json({ error: "Too many quote requests. Please retry shortly.", code: "rate_limited" }, { status: 429 })
    const parsed = CustomerQuoteInput.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return badRequest("Provide product IDs, quantities, purpose and an optional integer-cent budget only.")
    const db = await getDb()
    const [catalog, rules, offers] = await Promise.all([loadCatalog(db), loadRules(db), liveOffers(db)])
    return NextResponse.json(buildCustomerQuote(parsed.data, catalog, rules, offers))
  } catch (error) {
    return serverError(error)
  }
}
