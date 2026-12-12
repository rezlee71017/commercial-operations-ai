import { describe, expect, it, vi } from "vitest"
import { checkAssistantService } from "./assistant-status"

describe("assistant service health status", () => {
  it("reports not configured when the server URL is missing", async () => {
    const fetchFn = vi.fn()
    expect(await checkAssistantService({}, fetchFn as unknown as typeof fetch)).toBe("not_configured")
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it("checks the server-side health endpoint without exposing credentials", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "ok", providers: ["gemini"] }), { status: 200 }))
    expect(await checkAssistantService({ AI_SERVICE_URL: "http://localhost:8000/", AI_SERVICE_TOKEN: "secret" }, fetchFn as unknown as typeof fetch)).toBe("online")
    expect(fetchFn.mock.calls[0][0]).toBe("http://localhost:8000/health")
    expect(fetchFn.mock.calls[0][1].headers).toEqual({ "X-Internal-Token": "secret" })
  })

  it("does not report online when the service has no configured provider", async () => {
    expect(await checkAssistantService({ AI_SERVICE_URL: "http://localhost:8000" }, (async () => new Response(JSON.stringify({ status: "ok", providers: [] }), { status: 200 })) as unknown as typeof fetch)).toBe("offline")
  })

  it("reports offline for failed health checks", async () => {
    expect(await checkAssistantService({ AI_SERVICE_URL: "http://localhost:8000" }, (async () => new Response("down", { status: 503 })) as unknown as typeof fetch)).toBe("offline")
    expect(await checkAssistantService({ AI_SERVICE_URL: "http://localhost:8000" }, (async () => { throw new Error("offline") }) as unknown as typeof fetch)).toBe("offline")
  })
})
