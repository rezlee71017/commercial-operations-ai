import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { serverError } from "@/api/http";
import { getDb } from "@/db/client";
import { workflowRuns } from "@/db/schema";

export const dynamic = "force-dynamic";

// Public: bundles a seller approved. Only product ids and quantities; no request text, cost or margin.
export async function GET() {
  try {
    const db = await getDb();
    const rows = await db
      .select({ id: workflowRuns.id, proposal: workflowRuns.proposal })
      .from(workflowRuns)
      .where(eq(workflowRuns.status, "executed"))
      .orderBy(desc(workflowRuns.createdAt))
      .limit(6);
    const bundles = rows.flatMap((row, index) => row.proposal?.items?.length
      ? [{
          id: row.id,
          name: `Store bundle ${rows.length - index}`,
          items: row.proposal.items.map(({ productId, qty }) => ({ productId, qty })),
          discountPct: 0,
          explanation: "",
        }]
      : []);
    return NextResponse.json(bundles, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return serverError(error);
  }
}
