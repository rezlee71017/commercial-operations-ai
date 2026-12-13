export function toggleCompareIds(current: string[], productId: string, limit = 4): string[] {
  if (current.includes(productId)) return current.filter(id => id !== productId)
  if (current.length >= limit) return current
  return [...current, productId]
}
