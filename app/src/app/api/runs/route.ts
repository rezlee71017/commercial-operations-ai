import { NextResponse } from "next/server";
import { requireOperator } from "@/api/operator-auth";
import { serverError } from "@/api/http";
import { getDb } from "@/db/client";
import { getRunDetail, listRuns } from "@/db/runs";
import { toWorkspaceRun } from "@/design/rezalee/data/run-view";

export const dynamic = "force-dynamic";

// Single operator queue: full DB-backed records used by both Overview/Approvals and AI Hub.
export async function GET(req: Request) {
  const denied = requireOperator(req);
  if (denied) return denied;
  try {
    const db = await getDb();
    const rows = await listRuns(db, 50);
    const details = await Promise.all(rows.map(row => getRunDetail(db, row.id)));
    return NextResponse.json(details.flatMap(detail => detail ? [toWorkspaceRun(detail)] : []), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return serverError(e);
  }
}
