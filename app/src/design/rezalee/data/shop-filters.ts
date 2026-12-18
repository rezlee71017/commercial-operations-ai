export type FilterState = { query: string; category: string; brand: string; maxPrice: number; stockOnly: boolean; specKey: string; specValue: string }
export type FilterId = "query" | "category" | "brand" | "maxPrice" | "stockOnly" | "spec"

export const DEFAULT_MAX_PRICE = 2500

export function activeFilters(state: FilterState): Array<{ id: FilterId; label: string }> {
  const active: Array<{ id: FilterId; label: string }> = []
  if (state.query.trim()) active.push({ id: "query", label: `Search: ${state.query.trim()}` })
  if (state.category !== "All") active.push({ id: "category", label: state.category })
  if (state.brand !== "All") active.push({ id: "brand", label: state.brand })
  if (state.maxPrice < DEFAULT_MAX_PRICE) active.push({ id: "maxPrice", label: `Up to $${state.maxPrice}` })
  if (state.stockOnly) active.push({ id: "stockOnly", label: "In stock only" })
  if (state.specKey !== "All" && state.specValue !== "All") active.push({ id: "spec", label: `${state.specKey}: ${state.specValue}` })
  return active
}
