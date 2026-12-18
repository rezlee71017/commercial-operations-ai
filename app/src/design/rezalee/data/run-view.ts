import type { Run, RunEvent, RuleCheck, Proposal } from "../types"
import type { Proposal as StoredProposal } from "../../../core/types"

type StoredRun = {
  run: {
    id: string
    request: string
    status: string
    proposal: StoredProposal | null
    evaluation: { results?: Array<{ rule: string; passed: boolean; detail: string }> } | null
    createdAt: Date | string
  }
  events: Array<{ step: string; status: string; at: string; data?: unknown }>
}

function eventMessage(step: string, data: unknown): string {
  if (typeof data === "object" && data !== null) {
    const record = data as Record<string, unknown>
    if (typeof record.message === "string") return record.message
    if (typeof record.error === "string") return record.error
    if (typeof record.reply === "object" && record.reply !== null && "message" in record.reply && typeof record.reply.message === "string") return record.reply.message
    if (step === "proposal_generated" && "items" in record) return "Proposal generated and recorded."
  }
  const labels: Record<string, string> = {
    request_received: "Request received.",
    catalog_loaded: "Catalog loaded.",
    proposal_generated: "Proposal generation completed.",
    policy_checked: "Seller policy evaluated the proposal.",
    decision_recorded: "Human decision recorded.",
  }
  return labels[step] ?? step.replaceAll("_", " ")
}

export function toWorkspaceRun(stored: StoredRun): Run {
  const { run } = stored
  const allowedStatuses = new Set(["running", "needs_input", "awaiting_approval", "rejected_by_policy", "approved", "executed", "rejected", "failed"])
  const status = allowedStatuses.has(run.status) ? run.status as Run["status"] : "failed"
  const proposal: Proposal = run.proposal
    ? { items: run.proposal.items, discountPct: run.proposal.discountPct, explanation: run.proposal.explanation ?? "" }
    : { items: [], discountPct: 0, explanation: "" }
  const checks: RuleCheck[] = (run.evaluation?.results ?? []).filter(item =>
    item && typeof item.rule === "string" && typeof item.passed === "boolean" && typeof item.detail === "string",
  ).map(item => ({ rule: item.rule, passed: item.passed, detail: item.detail }))
  const events: RunEvent[] = stored.events.map(event => ({
    step: event.step,
    status: event.status === "started" ? "started" : event.status === "ok" ? "ok" : "failed",
    message: eventMessage(event.step, event.data),
    at: event.at,
  }))
  return { id: run.id, request: run.request, status, createdAt: run.createdAt instanceof Date ? run.createdAt.toISOString() : run.createdAt, proposal, checks, events }
}
