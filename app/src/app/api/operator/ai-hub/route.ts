import { NextResponse } from "next/server";
import { requireOperator } from "@/api/operator-auth";
import { serverError } from "@/api/http";
import { getAiHubData, type AiHubPeriod } from "@/db/ai-hub";
import { getDb } from "@/db/client";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = requireOperator(req);
  if (denied) return denied;
  try {
    const raw = new URL(req.url).searchParams.get("period");
    const period: AiHubPeriod = raw === "7" ? 7 : raw === "90" ? 90 : 30;
    return NextResponse.json(await getAiHubData(await getDb(), period));
  } catch (error) {
    return serverError(error);
  }
}
