import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { evaluateProposal } from "../core/policy"
import { openLocal, type DbHandle } from "./client"
import { decideRun } from "./execute"
import { loadCatalog, loadRules } from "./repo"
import { getRunDetail } from "./runs"
import { proposeSellerBundle } from "./seller-proposals"
import { sellerSnapshot } from "./seller-snapshot"
import { seedRezleeIfEmpty } from "./seed-rezlee"

let handle: DbHandle
beforeAll(async () => { handle = openLocal(); await handle.migrate(); await seedRezleeIfEmpty(handle.db) }, 90000)
afterAll(async () => { await handle?.close() })

describe("seller bundle proposal", () => {
  it("queues exactly the chosen products and executes only on approval", async () => {
    const db = handle.db
    const [catalog, rules] = await Promise.all([loadCatalog(db), loadRules(db)])
    const usable = catalog.filter(p => p.stock >= 2)
    const ids = usable.flatMap(a => usable.filter(b => a.compatibleWith?.includes(b.id)).map(b => [a.id, b.id])).find(pair => evaluateProposal({ items: pair.map(productId => ({ productId, qty: 1 })), discountPct: 0 }, catalog, rules).approvable)!
    const made = await proposeSellerBundle(db, { name: "Test pair", productIds: ids })
    if (!made.ok) throw new Error(made.message)
    const detail = (await getRunDetail(db, made.runId))!
    expect(detail.run.status).toBe("awaiting_approval")
    expect(detail.run.proposal!.items.map(i => i.productId)).toEqual(ids)
    expect(detail.order).toBeNull()
    expect(await decideRun(db, made.runId, "approve")).toMatchObject({ ok: true, status: "executed" })
  })

  it("refuses a pair the approval screen would block", async () => {
    const catalog = await loadCatalog(handle.db)
    const [a, b] = catalog.filter(p => p.stock >= 2 && !p.compatibleWith?.length)
    const result = await proposeSellerBundle(handle.db, { name: "Unrelated", productIds: [a.id, b.id] })
    expect(result).toMatchObject({ ok: false })
  })

  it("refuses unknown products and single items", async () => {
    expect((await proposeSellerBundle(handle.db, { name: "Bad", productIds: ["nope", "nope2"] })).ok).toBe(false)
    expect((await proposeSellerBundle(handle.db, { name: "One", productIds: ["ph1", "ph1"] })).ok).toBe(false)
  })

  it("loads a snapshot the agent can read", async () => {
    const snapshot = await sellerSnapshot(handle.db)
    expect(snapshot.catalog.length).toBeGreaterThan(0)
    expect(snapshot.segments.reduce((sum, s) => sum + s.customers, 0)).toBeGreaterThan(0)
  })
})
