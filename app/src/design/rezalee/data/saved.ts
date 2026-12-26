export type SavedSetup = { id: string; name: string; items: Array<{ productId: string; qty: number }> }

export const isSavedSetups = (v: unknown): v is SavedSetup[] =>
  Array.isArray(v) && v.every(s => !!s && typeof s.id === "string" && typeof s.name === "string" && Array.isArray(s.items))
