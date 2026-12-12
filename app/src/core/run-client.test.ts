import { describe, expect, it, vi } from "vitest"
import { submitWorkflowRequest } from "./run-client"

describe("seller workflow client", () => {
  it("submits to the real workflow API and reads its persisted run id", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response([
      JSON.stringify({ type: "run", runId: "db-run-1" }),
      JSON.stringify({ type: "event", event: { step: "request_received" } }),
      JSON.stringify({ type: "result", result: { status: "awaiting_approval" } }),
    ].join("\n") + "\n", { status: 200 }))
    const result = await submitWorkflowRequest("prepare a headset bundle", fetchFn as unknown as typeof fetch)
    expect(fetchFn).toHaveBeenCalledWith("/api/run", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ request: "prepare a headset bundle" }),
    }))
    expect(result.runId).toBe("db-run-1")
    expect(result.records.map(record => record.type)).toEqual(["run", "event", "result"])
  })

  it("surfaces real workflow errors instead of fabricating a local proposal", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ type: "error", error: "Provider unavailable" }) + "\n",
      { status: 200 },
    ))
    await expect(submitWorkflowRequest("prepare a headset bundle", fetchFn as unknown as typeof fetch)).rejects.toThrow("Provider unavailable")
  })

  it("rejects an incomplete stream without a final result", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ type: "run", runId: "db-run-1" }) + "\n",
      { status: 200 },
    ))
    await expect(submitWorkflowRequest("prepare a headset bundle", fetchFn as unknown as typeof fetch)).rejects.toThrow("without a final result")
  })

  it("reports HTTP errors from the API", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "DB unavailable" }), { status: 503 }))
    await expect(submitWorkflowRequest("prepare a headset bundle", fetchFn as unknown as typeof fetch)).rejects.toThrow("DB unavailable")
  })
})
