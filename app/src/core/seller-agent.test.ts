import { describe, expect, it } from "vitest"
import { answerWithRules, askSellerAgent, isGrounded, routeQuestion, type Chat } from "./seller-agent"
import { runSellerTool, type SellerSnapshot } from "./seller-tools"
import { evaluateProposal } from "./policy"

const day = (n: number) => new Date(Date.UTC(2026, 5, 30) - n * 86_400_000)
const product = (id: string, stock: number, priceCents = 10000, costCents = 6000) => ({ id, name: `Item ${id.toUpperCase()}`, category: "Audio", priceCents, costCents, stock, isSynthetic: true })
const snapshot: SellerSnapshot = {
  catalog: [product("a", 50), product("b", 2), product("c", 30, 10000, 9500)],
  rules: { minMarginPct: 25, maxDiscountPct: 30 },
  sales: [0, 1, 2, 3, 4, 40].map(n => ({ orderId: `o${n}`, productId: "b", qty: 2, unitPriceCents: 10000, orderTotalCents: 20000, at: day(n), synthetic: true })),
  onPromotion: new Set(),
  demand: { shoppers: 0, sampleShoppers: 0, opportunities: [], missed: [] },
  segments: [],
}

describe("seller tools", () => {
  it("compares a period with the one before it", () => {
    const result = runSellerTool(snapshot, "sales_overview", { days: 30 })!
    expect(result.rows[0]).toEqual(["Revenue", "$1,000.00", "$200.00", "+400%"])
    expect(result.notes.join(" ")).toContain("sample data")
  })

  it("proposes only discounts the margin rule allows", () => {
    const result = runSellerTool(snapshot, "promotion_candidates", { discountPct: 30 })!
    // Item C has a 5% margin, item B has no spare stock.
    expect(result.proposals).toEqual([{ kind: "promotion", name: "Item A · 20% week", productIds: ["a"], discountPct: 20, days: 7 }])
    const check = evaluateProposal({ items: [{ productId: "a", qty: 1 }], discountPct: 20 }, snapshot.catalog, snapshot.rules)
    expect(check.approvable).toBe(true)
  })

  it("skips products that are already on promotion", () => {
    expect(runSellerTool({ ...snapshot, onPromotion: new Set(["a"]) }, "promotion_candidates", {})!.proposals).toEqual([])
  })

  it("rejects unknown tools and out-of-range arguments", () => {
    expect(runSellerTool(snapshot, "delete_products", {})).toBeNull()
    expect(runSellerTool(snapshot, "toString", {})).toBeNull()
    expect(runSellerTool(snapshot, "sales_overview", { days: 100000 })).toBeNull()
  })
})

describe("seller agent", () => {
  it("routes the directive's example question", () => {
    expect(routeQuestion("Which products should I promote next week?")).toEqual([{ name: "promotion_candidates", args: {} }])
    expect(answerWithRules("hello", snapshot).results).toEqual([])
  })

  it("accepts a model answer whose figures come from the tools", async () => {
    let step = 0
    const chat: Chat = async () => (step++ === 0 ? { tool_calls: [{ id: "1", name: "sales_overview", args: {} }] } : { text: "Revenue was $1,000.00, up 400% (sample data)." })
    expect(await askSellerAgent("How are sales?", snapshot, chat)).toMatchObject({ mode: "model" })
  })

  it("discards an answer with an invented figure", async () => {
    let step = 0
    const chat: Chat = async () => (step++ === 0 ? { tool_calls: [{ id: "1", name: "sales_overview", args: {} }] } : { text: "Revenue was $9,999.00." })
    const answer = await askSellerAgent("How are sales?", snapshot, chat)
    expect(answer.mode).toBe("rules")
    expect(answer.note).toContain("discarded")
  })

  it("never sends cost or margin columns to the model", async () => {
    const seen: string[] = []
    let step = 0
    const chat: Chat = async request => {
      seen.push(...request.messages.filter(m => m.role === "tool").map(m => m.content!))
      return step++ === 0 ? { tool_calls: [{ id: "1", name: "promotion_candidates", args: {} }] } : { text: "Promote Item A." }
    }
    await askSellerAgent("What to promote?", snapshot, chat)
    expect(seen.join(" ")).toContain("Item A")
    expect(seen.join(" ")).not.toMatch(/Margin after|Units needed|40\.0%|costCents/)
  })

  it("falls back when the service fails", async () => {
    const answer = await askSellerAgent("stock?", snapshot, async () => { throw new Error("down") })
    expect(answer).toMatchObject({ mode: "rules" })
    expect(answer.results[0].tool).toBe("stock_risk")
  })

  it("treats small counts as free and larger figures as claims", () => {
    expect(isGrounded("3 products", [])).toBe(true)
    expect(isGrounded("42 units", ["units: 41"])).toBe(false)
  })
})
