import type { AssistantContextState, AssistantConversation, AssistantState } from "./persistence"

export function createAssistantConversation(id: string, welcome: AssistantConversation["messages"][number], now = Date.now()): AssistantConversation {
  return { id, title: "New shopping conversation", updatedAt: now, messages: [welcome] }
}

export function renameAssistantConversation(state: AssistantState, id: string, title: string, now = Date.now()): AssistantState {
  const cleanTitle = title.trim().slice(0, 60)
  if (!cleanTitle) return state
  return {
    ...state,
    conversations: state.conversations.map(conversation => conversation.id === id ? { ...conversation, title: cleanTitle, updatedAt: now } : conversation),
  }
}

export function deleteAssistantConversation(state: AssistantState, id: string, replacement: AssistantConversation): AssistantState {
  const remaining = state.conversations.filter(conversation => conversation.id !== id)
  const conversations = remaining.length ? remaining : [replacement]
  return {
    ...state,
    conversations,
    activeId: state.activeId === id ? conversations[0].id : state.activeId,
  }
}

export function reduceAssistantContext(current: AssistantContextState | undefined, patch: Partial<AssistantContextState>): AssistantContextState {
  return {
    ...(current ?? { preferredCategories: [], preferredBrands: [], viewedProductIds: [] }),
    ...patch,
  }
}


export function extractStatedBudget(message: string): number | undefined {
  const match = message.match(/(?:my\s+budget\s+is|budget(?:\s+of)?|under|below|maximum|max|up\s+to|less\s+than)\s*\$?\s*(\d+(?:\.\d+)?)/i)
  if (!match) return undefined
  const value = Number(match[1])
  return Number.isFinite(value) && value > 0 && value <= 1_000_000 ? value : undefined
}
