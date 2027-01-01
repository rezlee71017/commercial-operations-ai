import { eq } from "drizzle-orm"
import { evaluateProposal, relatedToPrimary } from "../core/policy"
import type { Proposal } from "../core/types"
import type { Db } from "./client"
import { loadCatalog, loadRules } from "./repo"
import { auditLog, runEvents, workflowRuns } from "./schema"
import { createRun } from "./runs"

export type SellerBundleResult = { ok: true; runId: string } | { ok: false; message: string }

/**
 * A bundle the seller put together goes to the approval queue with exactly those products.
 * No model is involved; the policy engine checks it now and again at approval (decideRun).
 */
export async function proposeSellerBundle(db: Db, input: { name: string; productIds: string[] }): Promise<SellerBundleResult> {
  const [catalog, rules] = await Promise.all([loadCatalog(db), loadRules(db)])
  const proposal: Proposal = { items: [...new Set(input.productIds)].map(productId => ({ productId, qty: 1 })), discountPct: 0, explanation: `Seller bundle: ${input.name}` }
  if (proposal.items.length < 2) return { ok: false, message: "Choose at least two different products." }
  const evaluation = evaluateProposal(proposal, catalog, rules)
  if (!evaluation.approvable) return { ok: false, message: evaluation.results.filter(r => !r.passed).map(r => r.detail).join("; ") }
  if (!relatedToPrimary(proposal.items.map(i => i.productId), catalog)) return { ok: false, message: "Every product needs a recorded relationship with the first one, or it cannot be approved." }
  const runId = await createRun(db, { request: `Seller bundle: ${input.name}`, owned: [], mode: "seller" })
  const at = new Date().toISOString()
  await db.insert(runEvents).values([
    { runId, seq: 0, step: "Seller proposal recorded", status: "ok", at, data: { proposal } },
    { runId, seq: 1, step: "policy_checked", status: "ok", at, data: { evaluation } },
  ])
  await db.update(workflowRuns).set({ proposal, evaluation, status: "awaiting_approval", finishedAt: new Date() }).where(eq(workflowRuns.id, runId))
  await db.insert(auditLog).values({ actor: "demo-merchant", action: "run.seller_proposed", entityType: "run", entityId: runId, data: { proposal } })
  return { ok: true, runId }
}
