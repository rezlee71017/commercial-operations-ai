import { NextResponse } from "next/server";
import { badRequest, serverError } from "@/api/http";
import { clientKey, createRateLimiter } from "@/api/rate-limit";
import { getDb } from "@/db/client";
import { DemandInput, recordDemand } from "@/db/demand";

export const dynamic = "force-dynamic";
const allow = createRateLimiter(120, 60_000);

export async function POST(req: Request) {
  if (!allow(clientKey(req))) return new NextResponse(null, { status: 429 });
  const parsed = DemandInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid event.");
  try {
    await recordDemand(await getDb(), parsed.data);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return serverError(error);
  }
}
