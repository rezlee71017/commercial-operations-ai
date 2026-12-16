export function toggleCompareIds(current: string[], productId: string, limit = 4): string[] {
  if (current.includes(productId)) return current.filter(id => id !== productId)
  if (current.length >= limit) return current
  return [...current, productId]
}

export function comparableSpecKeys(
  products: Array<{ category: string; specs: Record<string, string> }>,
  differencesOnly: boolean,
): string[] {
  if (!products.length) return []
  const keys = [...new Set(products.flatMap(product => Object.keys(product.specs)))]
  const crossCategory = new Set(products.map(product => product.category)).size > 1
  const sharedKeys = crossCategory ? keys.filter(key => products.every(product => Boolean(product.specs[key]))) : keys
  return differencesOnly
    ? sharedKeys.filter(key => new Set(products.map(product => product.specs[key] || "Not recorded")).size > 1)
    : sharedKeys
}
