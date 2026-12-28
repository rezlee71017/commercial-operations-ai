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
  return run(req)
}

// Question and answer over the same figures.
export async function POST(req: Request) {
  const input = await req.clone().json().catch(() => null) as { question?: unknown } | null
  const question = typeof input?.question === "string" ? input.question.trim().slice(0, 500) : ""
  if (question.length < 3) return NextResponse.json({ error: "Type a question first." }, { status: 400 })
  return run(req, question)
}

async function run(req: Request, question?: string) {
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
    const res = await fetch(`${base}/v1/${question ? "analyst" : "analytics"}`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { "X-Internal-Token": token } : {}) }, body: JSON.stringify(question ? { question, data: body } : body), signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (!res?.ok) {
      const failure = await res?.json().catch(() => null) as { detail?: unknown } | null
      return NextResponse.json({ error: typeof failure?.detail === "string" ? failure.detail : "The Python service did not answer. Wait for it to start, then retry." }, { status: 503 })
    }
    return NextResponse.json(await res.json());
  } catch (error) {
    return serverError(error);
  }
}
