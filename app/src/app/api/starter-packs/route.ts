import { NextResponse } from "next/server";
import { serverError } from "@/api/http";
import { compatPacks, starterPacks } from "@/core/together";
import { getDb } from "@/db/client";
import { loadBaskets } from "@/db/demand";
import { productCompat } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    const baskets = await loadBaskets(db);
    let packs = starterPacks(baskets.map((b) => b.items));
    if (!packs.length) packs = compatPacks((await db.select().from(productCompat)).map((r) => [r.productId, r.compatibleWithId]));
    return NextResponse.json({ packs, orders: baskets.length, syntheticOrders: baskets.filter((b) => b.synthetic).length });
  } catch (error) {
    return serverError(error);
  }
}
