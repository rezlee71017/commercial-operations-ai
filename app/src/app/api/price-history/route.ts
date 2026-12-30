import { NextResponse } from "next/server";
import { serverError } from "@/api/http";
import { priceHistory, SAMPLE_HISTORY_NOTE } from "@/core/price-history";
import { getDb } from "@/db/client";
import { loadCatalog } from "@/db/repo";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id") ?? "";
    const product = (await loadCatalog(await getDb())).find((p) => p.id === id);
    if (!product) return NextResponse.json({ error: "Unknown product.", code: "not_found" }, { status: 404 });
    return NextResponse.json({ productId: product.id, note: SAMPLE_HISTORY_NOTE, ...priceHistory(product.id, product.priceCents) });
  } catch (e) {
    return serverError(e);
  }
}
