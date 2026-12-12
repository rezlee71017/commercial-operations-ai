import { NextResponse } from "next/server";
import { requireOperator } from "@/api/operator-auth";
import { badRequest, serverError } from "@/api/http";
import { getDb } from "@/db/client";
import { ProductEditInput, updateProductPriceStock } from "@/db/repo";

export const dynamic = "force-dynamic";

// Body: { priceCents: 500..250000 (whole number), stock: 0..999 (whole number) }. Written to the audit log.
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = requireOperator(req);
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    const parsed = ProductEditInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return badRequest("priceCents must be a whole number 500-250000 and stock a whole number 0-999");
    }
    const saved = await updateProductPriceStock(await getDb(), id, parsed.data);
    if (!saved) return NextResponse.json({ error: "Product not found", code: "not_found" }, { status: 404 });
    return NextResponse.json(saved);
  } catch (e) {
    return serverError(e);
  }
}