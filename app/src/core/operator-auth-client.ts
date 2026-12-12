export function withOperatorToken(
  headers: Record<string, string>,
  token: string,
): Record<string, string> {
  const value = token.trim()
  return value ? { ...headers, Authorization: `Bearer ${value}` } : headers
}
