export type WorkflowStreamRecord =
  | { type: "run"; runId: string }
  | { type: "event"; event: unknown }
  | { type: "result"; result: unknown }
  | { type: "error"; error: string }

export async function submitWorkflowRequest(
  request: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ runId?: string; records: WorkflowStreamRecord[] }> {
  const response = await fetchFn("/api/run", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
    body: JSON.stringify({ request }),
  })
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null)
    const message = typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
      ? body.error
      : `The operations agent request failed (${response.status}).`
    throw new Error(message)
  }
  const text = await response.text()
  const records: WorkflowStreamRecord[] = []
  for (const line of text.split("\n").filter(Boolean)) {
    try {
      const value: unknown = JSON.parse(line)
      if (typeof value !== "object" || value === null || !("type" in value)) continue
      const record = value as Record<string, unknown>
      if (record.type === "run" && typeof record.runId === "string") records.push({ type: "run", runId: record.runId })
      else if (record.type === "event" && "event" in record) records.push({ type: "event", event: record.event })
      else if (record.type === "result" && "result" in record) records.push({ type: "result", result: record.result })
      else if (record.type === "error" && typeof record.error === "string") records.push({ type: "error", error: record.error })
    } catch {
      // Ignore malformed lines; a missing final result below turns truncation into a visible failure.
    }
  }
  const error = records.find(record => record.type === "error")
  if (error?.type === "error") throw new Error(error.error)
  if (!records.some(record => record.type === "result")) throw new Error("The operations workflow ended without a final result.")
  const run = records.find(record => record.type === "run")
  return { ...(run?.type === "run" ? { runId: run.runId } : {}), records }
}
