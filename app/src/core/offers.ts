/** Seller-approved offers. The same arithmetic runs on the server (authoritative) and in the browser (preview). */
export type Offer = { id: string; name: string; items: Array<{ productId: string; qty: number }>; discountPct: number; /** a promotion: applies to every unit, not once per set */ repeat?: boolean }
export type AppliedOffer = { id: string; name: string; savedCents: number }

export function applyOffers(lines: Array<{ productId: string; qty: number }>, offers: Offer[], priceCents: (id: string) => number | undefined): { savedCents: number; applied: AppliedOffer[] } {
  const left = new Map<string, number>()
  for (const line of lines) left.set(line.productId, (left.get(line.productId) ?? 0) + line.qty)
  const value = (offer: Offer) => Math.round((offer.items.reduce((sum, item) => sum + (priceCents(item.productId) ?? 0) * item.qty, 0) * offer.discountPct) / 100)
  const applied: AppliedOffer[] = []
  // Largest saving first; a unit can only be discounted once.
  for (const offer of [...offers].sort((a, b) => value(b) - value(a) || a.id.localeCompare(b.id))) {
    if (!offer.items.length || !offer.items.every(item => priceCents(item.productId) !== undefined && (left.get(item.productId) ?? 0) >= item.qty)) continue
    const times = offer.repeat ? Math.min(...offer.items.map(item => Math.floor(left.get(item.productId)! / item.qty))) : 1
    for (const item of offer.items) left.set(item.productId, left.get(item.productId)! - item.qty * times)
    applied.push({ id: offer.id, name: offer.name, savedCents: value(offer) * times })
  }
  return { savedCents: applied.reduce((sum, a) => sum + a.savedCents, 0), applied }
}
