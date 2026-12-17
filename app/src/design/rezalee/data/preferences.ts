export type ShopperPreferences = { brands: string[]; categories: string[]; budgetCents?: number }
type Rankable = { brand: string; category: string; priceCents: number }

export function hasPreferences(preferences: ShopperPreferences): boolean {
  return Boolean(preferences.brands.length || preferences.categories.length || preferences.budgetCents)
}

// Human-readable reasons, taken only from what the shopper saved.
export function preferenceMatches(product: Rankable, preferences: ShopperPreferences): string[] {
  const brands = preferences.brands.map(brand => brand.trim().toLowerCase())
  return [
    brands.includes(product.brand.toLowerCase()) ? "preferred brand" : "",
    preferences.categories.includes(product.category) ? "preferred category" : "",
    preferences.budgetCents && product.priceCents <= preferences.budgetCents ? "within budget" : "",
  ].filter(Boolean)
}

// Stable: products with equal match counts keep their catalog order. Nothing is hidden.
export function rankByPreferences<T extends Rankable>(products: T[], preferences: ShopperPreferences): T[] {
  if (!hasPreferences(preferences)) return products
  return [...products].sort((a, b) => preferenceMatches(b, preferences).length - preferenceMatches(a, preferences).length)
}
