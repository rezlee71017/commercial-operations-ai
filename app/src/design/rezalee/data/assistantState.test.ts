import { describe, expect, it } from "vitest"
import { createAssistantConversation, deleteAssistantConversation, extractStatedBudget, reduceAssistantContext, renameAssistantConversation } from "./assistantState"
import type { AssistantState } from "./persistence"

const welcome = { id: "welcome", role: "assistant" as const, text: "Hello" }
const conversation = createAssistantConversation("c1", welcome, 10)
const state: AssistantState = { activeId: "c1", conversations: [conversation], projectIds: [], context: { preferredCategories: ["Audio"], preferredBrands: [], viewedProductIds: ["p1"] } }

describe("assistant conversation state", () => {
  it("creates a persisted conversation with a stable initial message", () => {
    expect(createAssistantConversation("c2", welcome, 12)).toMatchObject({ id: "c2", title: "New shopping conversation", updatedAt: 12, messages: [welcome] })
  })
  it("renames without changing other conversations", () => {
    expect(renameAssistantConversation(state, "c1", "  Travel kit  ", 20).conversations[0]).toMatchObject({ title: "Travel kit", updatedAt: 20 })
    expect(renameAssistantConversation(state, "c1", "   ")).toBe(state)
  })
  it("deletes the active conversation and keeps a replacement", () => {
    const next = deleteAssistantConversation(state, "c1", createAssistantConversation("replacement", welcome, 30))
    expect(next.activeId).toBe("replacement")
    expect(next.conversations).toHaveLength(1)
  })
})

describe("assistant context reducer", () => {
  it("applies edits and removals without inventing fields", () => {
    const next = reduceAssistantContext(state.context, { preferredCategories: ["Computing"], viewedProductIds: [] })
    expect(next).toEqual({ preferredCategories: ["Computing"], preferredBrands: [], viewedProductIds: [] })
  })
})


describe("stated budget extraction", () => {
  it("captures only explicit positive budgets", () => {
    expect(extractStatedBudget("I need headphones under $150")).toBe(150)
    expect(extractStatedBudget("my budget is 125.50 dollars")).toBe(125.5)
    expect(extractStatedBudget("just browsing")).toBeUndefined()
    expect(extractStatedBudget("under $0")).toBeUndefined()
  })
})
