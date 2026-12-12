export function buildCompareShareUrl(baseUrl: string, productIds: string[]): string | null {
  const ids = [...new Set(productIds.filter(id => /^[A-Za-z0-9._:-]{1,64}$/.test(id)))].slice(0, 4)
  if (ids.length < 2) return null
  const url = new URL(baseUrl)
  url.searchParams.set("compare", ids.join(","))
  url.searchParams.delete("ai")
  return url.toString()
}
