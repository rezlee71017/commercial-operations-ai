/**
 * Read-only analysis tools of the Seller Intelligence Agent.
 * Every number comes from the database snapshot and deterministic code. Nothing here writes.
 */
import { z } from "zod"
import { maxAllowedDiscount } from "./actions"
import { forecastDemand, METHOD_LABEL } from "./forecast"
import { evaluateProposal, relatedToPrimary } from "./policy"
import type { Product, Rules } from "./types"

export type SellerSale = { orderId: string; productId: string; qty: number; unitPriceCents: number; orderTotalCents: number; at: Date; synthetic: boolean }
export type SellerSnapshot = {
  catalog: Product[]
  rules: Rules
  sales: SellerSale[]
  onPromotion: Set<string>
  demand: { shoppers: number; sampleShoppers: number; opportunities: Array<{ title: string; evidence: string }>; missed: Array<{ key: string; count: number }> }
  segments: Array<{ segment: string; customers: number; spentCents: number; action: string }>
}
export type SellerProposal =
  | { kind: "promotion"; name: string; productIds: string[]; discountPct: number; days: number }
  | { kind: "bundle"; name: string; productIds: string[] }
export type ToolResult = {
  tool: string
  title: string
  summary: string
  columns: string[]
  rows: string[][]
  /** Column indexes that hold cost or margin. They are never sent to a language model. */
  private?: number[]
  proposals: SellerProposal[]
  notes: string[]
}

const DAY = 86_400_000
const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const dayOf = (at: Date) => Math.floor(at.getTime() / DAY)
/** The newest order is "today", so an old demo database still has a recent period. */
const lastDay = (s: SellerSnapshot) => s.sales.reduce((max, sale) => Math.max(max, dayOf(sale.at)), 0)
const inWindow = (s: SellerSnapshot, days: number, back = 0) => {
  const end = lastDay(s) - back
  return s.sales.filter(sale => { const d = dayOf(sale.at); return d <= end && d > end - days })
}
const unitsBy = (sales: SellerSale[]) => sales.reduce((map, sale) => map.set(sale.productId, (map.get(sale.productId) ?? 0) + sale.qty), new Map<string, number>())
const sampleNote = (s: SellerSnapshot) => {
  const share = s.sales.length ? s.sales.filter(x => x.synthetic).length / s.sales.length : 0
  return share === 0 ? [] : [share === 1 ? "All order history is sample data, not real sales." : `${Math.round(share * 100)}% of order lines are sample data.`]
}
const result = (tool: string, title: string, summary: string, extra: Partial<ToolResult> = {}): ToolResult => ({ tool, title, summary, columns: [], rows: [], proposals: [], notes: [], ...extra })

const days = z.number().int().min(7).max(180).default(30)
const limit = z.number().int().min(1).max(10).default(5)

function salesOverview(s: SellerSnapshot, args: { days: number }) {
  if (!s.sales.length) return result("sales_overview", "Sales", "There are no recorded orders yet.")
  const stats = (sales: SellerSale[]) => {
    const orders = new Map(sales.map(x => [x.orderId, x.orderTotalCents]))
    const revenue = [...orders.values()].reduce((a, b) => a + b, 0)
    return { revenue, orders: orders.size, units: sales.reduce((a, b) => a + b.qty, 0), aov: orders.size ? Math.round(revenue / orders.size) : 0 }
  }
  const now = stats(inWindow(s, args.days))
  const before = stats(inWindow(s, args.days, args.days))
  const change = (a: number, b: number) => (b ? `${a >= b ? "+" : ""}${Math.round(((a - b) * 100) / b)}%` : "n/a")
  return result("sales_overview", `Sales, last ${args.days} days`, `Revenue ${usd(now.revenue)} from ${now.orders} orders (${change(now.revenue, before.revenue)} against the ${args.days} days before).`, {
    columns: ["Measure", "This period", "Period before", "Change"],
    rows: [["Revenue", usd(now.revenue), usd(before.revenue), change(now.revenue, before.revenue)], ["Orders", String(now.orders), String(before.orders), change(now.orders, before.orders)], ["Units", String(now.units), String(before.units), change(now.units, before.units)], ["Average order value", usd(now.aov), usd(before.aov), change(now.aov, before.aov)]],
    notes: ["Revenue is the sum of order totals. Days are counted back from the newest order.", ...sampleNote(s)],
  })
}

function productPerformance(s: SellerSnapshot, args: { days: number; sort: "best" | "slowest"; limit: number }) {
  const units = unitsBy(inWindow(s, args.days))
  const list = s.catalog.filter(p => args.sort === "best" ? (units.get(p.id) ?? 0) > 0 : p.stock > 0)
    .sort((a, b) => (args.sort === "best" ? (units.get(b.id) ?? 0) - (units.get(a.id) ?? 0) : (units.get(a.id) ?? 0) - (units.get(b.id) ?? 0) || b.stock - a.stock) || a.id.localeCompare(b.id))
    .slice(0, args.limit)
  const title = args.sort === "best" ? `Best sellers, last ${args.days} days` : `Slowest stock, last ${args.days} days`
  if (!list.length) return result("product_performance", title, "No products match.", { notes: sampleNote(s) })
  return result("product_performance", title, args.sort === "best" ? `${list[0].name} sold the most units.` : `${list[0].name} is moving the slowest among stocked products.`, {
    columns: ["Product", "Units sold", "In stock", "Price"],
    rows: list.map(p => [p.name, String(units.get(p.id) ?? 0), String(p.stock), usd(p.priceCents)]),
    notes: sampleNote(s),
  })
}

function stockRisk(s: SellerSnapshot, args: { limit: number }) {
  if (!s.sales.length) return result("stock_risk", "Stock risk", "There is no sales history to estimate demand from.")
  const end = lastDay(s)
  const length = Math.min(60, end - s.sales.reduce((min, x) => Math.min(min, dayOf(x.at)), end) + 1)
  const series = new Map(s.catalog.map(p => [p.id, new Array<number>(length).fill(0)]))
  for (const sale of s.sales) {
    const index = length - 1 - (end - dayOf(sale.at))
    const row = series.get(sale.productId)
    if (row && index >= 0) row[index] += sale.qty
  }
  const forecast = forecastDemand(series)
  const list = s.catalog.flatMap(p => {
    const rate = forecast.dailyUnits.get(p.id) ?? 0
    const sold = series.get(p.id)!.slice(-30).reduce((a, b) => a + b, 0)
    const cover = rate > 0 ? p.stock / rate : Infinity
    return sold && (cover < 14 || p.stock <= 3) ? [{ p, sold, cover }] : []
  }).sort((a, b) => a.cover - b.cover || a.p.id.localeCompare(b.p.id)).slice(0, args.limit)
  return result("stock_risk", "Stock risk", list.length ? `${list.length} selling product(s) may run out within two weeks or are nearly empty. Restock from Today's actions on the Overview.` : "No selling product is close to running out.", {
    columns: ["Product", "In stock", "Sold in 30 days", "Estimated days left"],
    rows: list.map(x => [x.p.name, String(x.p.stock), String(x.sold), Number.isFinite(x.cover) ? String(Math.floor(x.cover)) : "n/a"]),
    notes: [`Days left is an estimate: ${METHOD_LABEL[forecast.method]}, mean error ${forecast.maeByMethod[forecast.method].toFixed(3)} units per product per day.`, ...sampleNote(s)],
  })
}

function promotionCandidates(s: SellerSnapshot, args: { limit: number; discountPct: number }) {
  const units = unitsBy(inWindow(s, 30))
  const list = s.catalog.flatMap(p => {
    const allowed = maxAllowedDiscount(p, s.rules)
    const pct = Math.min(args.discountPct, allowed)
    const sold = units.get(p.id) ?? 0
    if (p.stock < 10 || pct < 5 || s.onPromotion.has(p.id)) return []
    // Months of stock at the current rate: the more stock waiting, the stronger the case.
    return [{ p, pct, sold, waiting: p.stock / Math.max(sold, 0.5) }]
  }).sort((a, b) => b.waiting - a.waiting || b.p.stock * b.p.costCents - a.p.stock * a.p.costCents || a.p.id.localeCompare(b.p.id)).slice(0, args.limit)
  if (!list.length) return result("promotion_candidates", "What to promote", `No product has spare stock and room for a discount of at least 5% under your rules (minimum margin ${s.rules.minMarginPct}%, cap ${s.rules.maxDiscountPct}%).`)
  const rows = list.map(({ p, pct, sold }) => {
    const price = Math.round((p.priceCents * (100 - pct)) / 100)
    const before = p.priceCents - p.costCents
    const after = price - p.costCents
    return { p, pct, row: [p.name, String(p.stock), String(sold), `${pct}%`, `${usd(p.priceCents)} → ${usd(price)}`, `${((after * 100) / price).toFixed(1)}%`, after > 0 ? `${(before / after).toFixed(2)}×` : "n/a"] }
  })
  const capped = list.some(x => x.pct < args.discountPct)
  return result("promotion_candidates", "What to promote next week", `${list.length} product(s) have spare stock and pass your margin rule. Each discount is a proposal: nothing changes until you approve it in Promotions.`, {
    columns: ["Product", "In stock", "Sold in 30 days", "Discount", "Price", "Margin after", "Units needed for the same profit"],
    rows: rows.map(x => x.row),
    private: [5, 6],
    proposals: rows.map(x => ({ kind: "promotion", name: `${x.p.name} · ${x.pct}% week`.slice(0, 120), productIds: [x.p.id], discountPct: x.pct, days: 7 })),
    notes: ["A discount does not guarantee more sales. The last column shows how much volume must grow to earn the same profit.", ...(capped ? ["Some discounts were lowered to what your rules allow."] : []), ...sampleNote(s)],
  })
}

function bundleCandidates(s: SellerSnapshot, args: { limit: number }) {
  const baskets = new Map<string, Set<string>>()
  for (const sale of s.sales) baskets.set(sale.orderId, (baskets.get(sale.orderId) ?? new Set()).add(sale.productId))
  const pairs = new Map<string, number>()
  for (const basket of baskets.values()) {
    const ids = [...basket].sort()
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) pairs.set(`${ids[i]}|${ids[j]}`, (pairs.get(`${ids[i]}|${ids[j]}`) ?? 0) + 1)
  }
  const byId = new Map(s.catalog.map(p => [p.id, p]))
  const allowed = (ids: string[]) => relatedToPrimary(ids, s.catalog) && evaluateProposal({ items: ids.map(productId => ({ productId, qty: 1 })), discountPct: 0 }, s.catalog, s.rules).approvable
  const bought = [...pairs].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).flatMap(([key, count]) => {
    const ids = key.split("|")
    return count >= 2 && allowed(ids) ? [{ ids, evidence: `Bought together in ${count} orders` }] : []
  })
  // With too little co-purchase history, fall back to recorded compatibility, and say so.
  const fits = s.catalog.flatMap(p => {
    const main = p.compatibleWith?.map(id => byId.get(id)).find(m => m && m.stock > 0)
    return main && p.stock > 0 && allowed([main.id, p.id]) ? [{ ids: [main.id, p.id], evidence: "Recorded as compatible (no co-purchase evidence)" }] : []
  })
  const list = [...bought, ...fits].slice(0, args.limit)
  const name = (id: string) => byId.get(id)?.name ?? id
  return result("bundle_candidates", "Bundle ideas", list.length ? `${list.length} pair(s) pass the current rules.` : "No pair passes the current rules.", {
    columns: ["Products", "Evidence", "Price together"],
    rows: list.map(x => [x.ids.map(name).join(" + "), x.evidence, usd(x.ids.reduce((sum, id) => sum + byId.get(id)!.priceCents, 0))]),
    proposals: list.map(x => ({ kind: "bundle", name: x.ids.map(name).join(" + ").slice(0, 120), productIds: x.ids })),
    notes: ["Only pairs with a recorded relationship are listed, because approval requires one.", "Buying together is a correlation, not proof that a bundle will sell.", ...sampleNote(s)],
  })
}

function demandSignals(s: SellerSnapshot) {
  const d = s.demand
  const rows = [...d.opportunities.slice(0, 5).map(o => [o.title, o.evidence]), ...d.missed.slice(0, 5).map(m => [`Search with no result: "${m.key}"`, `${m.count} time(s)`])]
  return result("demand_signals", "Unmet demand", rows.length ? `${d.opportunities.length} opportunity(ies) from ${d.shoppers} recorded shopper plans and ${d.missed.length} search(es) with no result.` : "No unmet demand has been recorded yet.", {
    columns: ["Signal", "Evidence"], rows,
    notes: d.sampleShoppers ? [`${d.sampleShoppers} of the shopper plans are samples.`] : [],
  })
}

function customerSegments(s: SellerSnapshot) {
  return result("customer_segments", "Customer segments", "Segments by recency and number of orders. Start a campaign from Customers.", {
    columns: ["Segment", "Customers", "Spent", "Suggested action"],
    rows: s.segments.map(x => [x.segment, String(x.customers), usd(x.spentCents), x.action]),
    notes: ["These customers are simulated. No real customer data is collected."],
  })
}

function storeRules(s: SellerSnapshot) {
  return result("store_rules", "Your store rules", `Discounts can be at most ${s.rules.maxDiscountPct}% and must keep at least ${s.rules.minMarginPct}% margin. Every approval checks this again.`, {
    columns: ["Rule", "Value"],
    rows: [["Minimum margin", `${s.rules.minMarginPct}%`], ["Maximum discount", `${s.rules.maxDiscountPct}%`], ["Bundle discount tiers", String(s.rules.bundleDiscountTiers?.length ?? 0)]],
  })
}

type Tool = { description: string; args: z.ZodType; parameters: Record<string, unknown>; run: (s: SellerSnapshot, args: never) => ToolResult }
const object = (properties: Record<string, unknown> = {}) => ({ type: "object", properties })
const int = (description: string) => ({ type: "integer", description })

export const sellerTools = {
  sales_overview: { description: "Revenue, orders, units and average order value, compared with the previous period.", args: z.object({ days }), parameters: object({ days: int("7 to 180, default 30") }), run: salesOverview },
  product_performance: { description: "Best selling or slowest moving products.", args: z.object({ days, sort: z.enum(["best", "slowest"]).default("best"), limit }), parameters: object({ days: int("7 to 180"), sort: { type: "string", enum: ["best", "slowest"] }, limit: int("1 to 10") }), run: productPerformance },
  stock_risk: { description: "Selling products that may run out soon.", args: z.object({ limit }), parameters: object({ limit: int("1 to 10") }), run: stockRisk },
  promotion_candidates: { description: "Products worth promoting, with discounts that pass the margin rule.", args: z.object({ limit, discountPct: z.number().int().min(5).max(90).default(15) }), parameters: object({ limit: int("1 to 10"), discountPct: int("wanted discount in percent, default 15") }), run: promotionCandidates },
  bundle_candidates: { description: "Product pairs that could be sold as a bundle.", args: z.object({ limit }), parameters: object({ limit: int("1 to 10") }), run: bundleCandidates },
  demand_signals: { description: "What shoppers looked for and could not get.", args: z.object({}), parameters: object(), run: demandSignals },
  customer_segments: { description: "Customer segments (simulated customers).", args: z.object({}), parameters: object(), run: customerSegments },
  store_rules: { description: "The seller's margin and discount rules.", args: z.object({}), parameters: object(), run: storeRules },
} satisfies Record<string, Tool>

export type ToolName = keyof typeof sellerTools

export function runSellerTool(snapshot: SellerSnapshot, name: string, rawArgs: unknown): ToolResult | null {
  if (!Object.hasOwn(sellerTools, name)) return null
  const tool = sellerTools[name as ToolName] as unknown as Tool
  const args = tool.args.safeParse(rawArgs ?? {})
  return args.success ? tool.run(snapshot, args.data as never) : null
}
