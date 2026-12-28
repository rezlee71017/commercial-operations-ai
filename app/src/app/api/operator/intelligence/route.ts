import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { serverError } from "@/api/http";
import { requireOperator } from "@/api/operator-auth";
import { getDb } from "@/db/client";
import { loadCatalog } from "@/db/repo";
import { orderItems, orders } from "@/db/schema";

export const dynamic = "force-dynamic";

// Sends recorded order lines to the Python service; the numbers are computed there.
export async function GET(req: Request) {
  const denied = requireOperator(req);
  if (denied) return denied;
  const base = process.env.AI_SERVICE_URL?.replace(/\/+$/, "");
  if (!base) return NextResponse.json({ error: "The Python service is not configured. Start with npm run dev:all." }, { status: 503 });
  try {
    const db = await getDb();
    const [catalog, rows] = await Promise.all([
      loadCatalog(db),
      db.select({ order: orders, item: orderItems }).from(orderItems).innerJoin(orders, eq(orders.id, orderItems.orderId)).limit(30000),
    ]);
    const body = {
      products: catalog.map(p => ({ id: p.id, name: p.name, category: p.category, stock: p.stock, price_cents: p.priceCents })),
      lines: rows.map(({ order, item }) => ({ order_id: order.id, at: order.createdAt.toISOString(), product_id: item.productId, qty: item.qty, revenue_cents: item.unitPriceCents * item.qty })),
    };
    const token = process.env.AI_SERVICE_TOKEN;
    const res = await fetch(`${base}/v1/analytics`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { "X-Internal-Token": token } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (!res?.ok) return NextResponse.json({ error: "The Python service did not answer. Wait for it to start, then retry." }, { status: 503 });
    return NextResponse.json(await res.json());
  } catch (error) {
    return serverError(error);
  }
}
