import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOperator } from "@/api/operator-auth";
import { badRequest, serverError } from "@/api/http";
import { getDb } from "@/db/client";
import { editRunProposal } from "@/db/execute";
import { getRunDetail as readRunDetail } from "@/db/runs";

export const dynamic = "force-dynamic";

const ProposalInput = z.object({
  items: z.array(z.object({ productId: z.string().min(1).max(64), qty: z.number().int().min(1).max(99) }).strict()).min(1).max(20),
  discountPct: z.number().min(0).max(90),
  explanation: z.string().max(1000).optional(),
  budgetCents: z.number().int().nonnegative().optional(),
}).strict();

// Operator-only: the stored run includes the full evaluation (cost and margin).
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = requireOperator(req);
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    const detail = await readRunDetail(await getDb(), id);
    if (!detail) return NextResponse.json({ error: "Run not found", code: "not_found" }, { status: 404 });
    return NextResponse.json(detail);
  } catch (error) {
    return serverError(error);
  }
}

// Editing updates a pending proposal only. The approval endpoint remains the sole execution path.
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = requireOperator(req);
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    const body: unknown = await req.json().catch(() => null);
    const rawProposal = typeof body === "object" && body !== null && "proposal" in body ? body.proposal : undefined;
    const parsed = ProposalInput.safeParse(rawProposal);
    if (!parsed.success) return badRequest("Provide a valid proposal with product IDs, quantities and a seller-rule-bounded discount.");
    const result = await editRunProposal(await getDb(), id, parsed.data);
    if (result.ok) return NextResponse.json(result);
    const status = result.code === "not_found" ? 404 : result.code === "not_awaiting" ? 409 : 422;
    return NextResponse.json(result, { status });
  } catch (error) {
    return serverError(error);
  }
}
