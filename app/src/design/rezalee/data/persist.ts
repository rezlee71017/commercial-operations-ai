/**
 * Backwards-compatible adapter for legacy UI persistence calls.
 * All values are stored through the same versioned localStorage envelope in persistence.ts.
 * New UI code should use usePersistedState directly.
 */
import { readPersistedState, writePersistedState } from "./persistence"

export const KEYS = {
  compareSelection: "rezlee:compareSelection",
  shoppingProject: "rezlee:shoppingProject",
} as const

export function loadJson<T>(key: string, fallback: T): T {
  if (key === KEYS.compareSelection) return readPersistedState("compare", fallback)
  if (key === KEYS.shoppingProject) {
    const assistant = readPersistedState<{ projectIds?: unknown } | null>("assistant", null)
    return Array.isArray(assistant?.projectIds) ? assistant.projectIds as T : fallback
  }
  return fallback
}

export function saveJson(key: string, value: unknown): void {
  if (key === KEYS.compareSelection && Array.isArray(value)) writePersistedState("compare", value)
  // Shopping-project IDs are persisted atomically with the assistant conversation state.
}
