import { describe, expect, it } from "vitest"
import { toWorkspaceRun } from "./run-view"

describe("database workflow run projection", () => {
  it("maps stored proposals, checks and events into the workspace queue shape", () => {
    const run = toWorkspaceRun({
      run: {
        id: "run-1", request: "prepare headphones", status: "awaiting_approval",
        proposal: { items: [{ productId: "a1", qty: 1 }], discountPct: 0, explanation: "catalog match" },
        evaluation: { results: [{ rule: "stock_available", passed: true, detail: "ok" }] },
        createdAt: "2026-12-12T10:00:00.000Z",
      },
      events: [{ step: "request_received", status: "ok", at: "2026-12-12T10:00:01.000Z", data: { request: "prepare headphones" } }],
    })
    expect(run.status).toBe("awaiting_approval")
    expect(run.proposal.items[0].productId).toBe("a1")
    expect(run.checks).toEqual([{ rule: "stock_available", passed: true, detail: "ok" }])
    expect(run.events[0].message).toBe("Request received.")
  })

  it("safely maps absent proposal/evaluation and unknown statuses", () => {
    const run = toWorkspaceRun({
      run: { id: "run-2", request: "test", status: "unknown", proposal: null, evaluation: null, createdAt: "2026-12-12T10:00:00Z" },
      events: [],
    })
    expect(run.status).toBe("failed")
    expect(run.proposal.items).toEqual([])
    expect(run.checks).toEqual([])
  })
})
