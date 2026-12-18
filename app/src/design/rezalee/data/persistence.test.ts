import { describe, expect, it } from "vitest"
import { isAssistantState, type AssistantState } from "./persistence"

const conversationState: AssistantState = {
  activeId: "conversation-1",
  conversations: [{ id: "conversation-1", title: "Headphones for travel", updatedAt: 100, messages: [
    { id: "welcome", role: "assistant", text: "Welcome" },
    { id: "user-1", role: "user", text: "Find headphones under my budget" },
    { id: "assistant-1", role: "assistant", text: "Here are options", offlineFallback: true, suggestions: ["Compare these"], toolTrace: [{ tool: "search_products", resultSummary: "Returned 2 catalog products", ok: true }] },
  ] }],
  projectIds: ["headphones-1"],
  memoryByConversationId: { "conversation-1": { budgetCents: 15000, preferredCategories: ["Audio"], preferredBrands: ["Sonora"] } },
  viewedIds: ["headphones-1"],
}

describe("assistant persisted state", () => {
  it("accepts conversations with per-conversation stated memory and trace metadata", () => {
    expect(isAssistantState(conversationState)).toBe(true)
  })

  it("remains backward-compatible with older conversation records", () => {
    const olderState = {
      activeId: conversationState.activeId,
      conversations: conversationState.conversations,
      projectIds: conversationState.projectIds,
    }
    expect(isAssistantState(olderState)).toBe(true)
  })

  it("rejects invalid budget memory and malformed trace records", () => {
    expect(isAssistantState({ ...conversationState, memoryByConversationId: { "conversation-1": { budgetCents: 0, preferredCategories: [], preferredBrands: [] } } })).toBe(false)
    const invalidTrace = { ...conversationState, conversations: [{ ...conversationState.conversations[0], messages: [{ id: "a", role: "assistant", toolTrace: [{ tool: "x", resultSummary: "ok", ok: "yes" }] }] }] }
    expect(isAssistantState(invalidTrace)).toBe(false)
  })
  it("accepts legacy assistant project ids and optional conversation-scoped projects", () => {
    const legacy = { activeId: "c1", conversations: [{ id: "c1", title: "One", updatedAt: 1, messages: [] }], projectIds: ["p1"] }
    expect(isAssistantState(legacy)).toBe(true)
    expect(isAssistantState({ ...legacy, projectIdsByConversationId: { c1: ["p2"], c2: [] }, viewedIdsByConversationId: { c1: ["p3"], c2: [] }, rejectedProductIdsByConversationId: { c1: ["p4"] } })).toBe(true)
    expect(isAssistantState({ ...legacy, projectIdsByConversationId: { c1: [1] } })).toBe(false)
  })

})
