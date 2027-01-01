import { NextResponse } from "next/server";
import { serverError } from "@/api/http";
import { compatPacks, starterPacks } from "@/core/together";
import { getDb } from "@/db/client";
import { loadBaskets } from "@/db/demand";
import { loadCatalog } from "@/db/repo";
import { productCompat } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    const baskets = await loadBaskets(db);
    let packs = starterPacks(baskets.map((b) => b.items));
    if (!packs.length) packs = compatPacks((await db.select().from(productCompat)).map((r) => [r.productId, r.compatibleWithId]));
    // Never offer a pack that cannot be bought today.
    const inStock = new Set((await loadCatalog(db)).filter((p) => p.stock > 0).map((p) => p.id));
    if (!packs.every((pack) => pack.ids.every((id) => inStock.has(id)))) {
      const links = (await db.select().from(productCompat)).map((r) => [r.productId, r.compatibleWithId] as [string, string]);
      packs = starterPacks(baskets.map((b) => b.items.filter((id) => inStock.has(id))));
      if (!packs.length) packs = compatPacks(links.filter(([a, b]) => inStock.has(a) && inStock.has(b)));
    }
    return NextResponse.json({ packs, orders: baskets.length, syntheticOrders: baskets.filter((b) => b.synthetic).length });
  } catch (error) {
    return serverError(error);
  }
}
