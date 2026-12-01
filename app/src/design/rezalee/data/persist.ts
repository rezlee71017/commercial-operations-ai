/**
 * Safe sessionStorage helpers for demo UI state (compare selection, shopping brief/project).
 * Falls back to in-memory when sessionStorage is unavailable (SSR, private mode, quota).
 */

const memory = new Map<string, string>()

function canUseStorage(): boolean {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return false
    const k = "__rz_test__"
    window.sessionStorage.setItem(k, "1")
    window.sessionStorage.removeItem(k)
    return true
  } catch {
    return false
  }
}

const useStore = canUseStorage()

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = useStore ? window.sessionStorage.getItem(key) : memory.get(key)
    if (raw == null) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function saveJson(key: string, value: unknown): void {
  try {
    const raw = JSON.stringify(value)
    if (useStore) window.sessionStorage.setItem(key, raw)
    else memory.set(key, raw)
  } catch {
    // quota or serialization failure — keep previous value
  }
}

export const KEYS = {
  compareSelection: "rezlee:compareSelection",
  shoppingProject: "rezlee:shoppingProject",
} as const
