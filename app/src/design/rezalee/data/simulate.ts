// Seeded simulation for demos. Everything here is invented and must be shown as simulated.
export function seeded(text: string) {
  let a = [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function simulateOffer(id: string, totalCents: number, costCents: number, discountPct: number, days = 14) {
  const rand = seeded(id)
  const views = Math.round(days * (20 + rand() * 30))
  const clicks = Math.round(views * (0.08 + rand() * 0.07 + discountPct / 500))
  const orders = Math.max(1, Math.round(clicks * (0.04 + rand() * 0.05 + discountPct / 1000)))
  return { days, views, clicks, orders, revenueCents: orders * totalCents, profitCents: orders * (totalCents - costCents) }
}

export type SampleOrder = { id: string; status: string; createdAt: string; totalCents: number; items: Array<{ productId: string; qty: number }>; isSynthetic: boolean; source: string }

/** Two years of sample orders, so every period up to one year has a previous period to compare with. */
export function sampleOrders(products: Array<{ id: string; priceCents: number }>, now: number): SampleOrder[] {
  if (!products.length) return []
  const rand = seeded("sample-orders")
  const rows: SampleOrder[] = []
  for (let d = 0; d < 730; d++) {
    const count = 1 + Math.floor(rand() * 4 + (730 - d) / 365)
    for (let i = 0; i < count; i++) {
      const product = products[Math.floor(rand() * rand() * products.length)]
      const qty = 1 + Math.floor(rand() * 2)
      rows.push({ id: `SIM-${d}-${i}`, status: "executed", createdAt: new Date(now - d * 86_400_000 - rand() * 40_000_000).toISOString(), totalCents: product.priceCents * qty, items: [{ productId: product.id, qty }], isSynthetic: true, source: "sample" })
    }
  }
  return rows
}
