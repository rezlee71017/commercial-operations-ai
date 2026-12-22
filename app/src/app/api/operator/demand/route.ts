import { NextResponse } from "next/server";
import { serverError } from "@/api/http";
import { requireOperator } from "@/api/operator-auth";
import { associationPairs } from "@/core/together";
import { getDb } from "@/db/client";
import { demandSummary, loadBaskets } from "@/db/demand";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = requireOperator(req);
  if (denied) return denied;
  try {
    const db = await getDb();
    const baskets = await loadBaskets(db);
    return NextResponse.json({
      ...(await demandSummary(db)),
      pairs: associationPairs(baskets.map((b) => b.items)).slice(0, 8),
      baskets: baskets.map((b) => b.items),
      syntheticOrders: baskets.filter((b) => b.synthetic).length,
    });
  } catch (error) {
    return serverError(error);
  }
}
