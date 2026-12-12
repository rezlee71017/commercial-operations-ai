import { NextResponse } from "next/server";
import { badRequest, serverError } from "@/api/http";
import { clientKey, createRateLimiter } from "@/api/rate-limit";
import { CustomerQuoteInput } from "@/core/customer-quote";
import { getDb } from "@/db/client";
import { createDemoCustomerOrder } from "@/db/customer-orders";

export const dynamic = "force-dynamic";
const allow = createRateLimiter(10, 60_000);

export async function POST(req: Request) {
  try {
    if (!allow(clientKey(req))) return NextResponse.json({ error: "Too many checkout attempts. Please retry shortly.", code: "rate_limited" }, { status: 429 });
    const idempotencyKey = req.headers.get("idempotency-key")?.trim() ?? "";
    if (!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) return badRequest("A valid Idempotency-Key header is required.");
    const parsed = CustomerQuoteInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return badRequest("Provide product IDs, quantities, purpose and an optional integer-cent budget only.");
    const result = await createDemoCustomerOrder(await getDb(), parsed.data, idempotencyKey);
    if (!result.ok) {
      const status = result.code === "idempotency_conflict" ? 409 : 422;
      return NextResponse.json(result, { status });
    }
    return NextResponse.json({ ...result, mode: "demo", paymentCollected: false }, { status: result.replay ? 200 : 201 });
  } catch (error) {
    return serverError(error);
  }
}
