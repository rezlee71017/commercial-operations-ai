import { describe, expect, it } from "vitest"
import { products, bundle } from "./demo"
import type { MerchantProduct } from "../types"
import { NEEDS, applyDealBreakers, decisionVerdict, glossaryFor, quizResult, setupGaps, tierSetups, totalCents, upgradeOptions } from "./needs"

const byId = (id: string) => products.find(product => product.id === id)!
const mk = (id: string, over: Partial<MerchantProduct> = {}): MerchantProduct => ({ ...byId("a1"), id, name: id, kind: "Test", compatibleWith: [], complementaryWith: [], compatibility: {}, specs: {}, strengths: [], isSynthetic: false, stock: 5, priceCents: 1000, brand: "B", ...over })

describe("Shop by Need", () => {
  it.each(NEEDS.map(need => [need.id, need.goal] as const))("need '%s' produces a Saver, Balanced and Pro setup on the real catalog", (_id, goal) => {
    const setups = tierSetups(goal, 100_000_000, products, bundle)
    const built = setups.filter(setup => setup.proposal)
    expect(built.length, goal).toBe(3)
    for (const setup of built) {
      expect(setup.proposal!.items.length).toBeGreaterThanOrEqual(2)
      expect(setup.totalCents).toBeGreaterThan(0)
    }
  })
})

describe("Quick Start Quiz", () => {
  it("every need and band gives a $10-rounded budget that really builds the chosen tier", () => {
    for (const need of NEEDS) {
      for (const band of ["tight", "standard", "flexible"] as const) {
        const result = quizResult(need.id, band, products, bundle)
        expect(result, `${need.id}/${band}`).not.toBeNull()
        expect(result!.budgetCents % 1000).toBe(0)
        const chosen = tierSetups(result!.goal, result!.budgetCents, products, bundle).find(setup => setup.tier === result!.tier)!
        expect(chosen.proposal, `${need.id}/${band}`).not.toBeNull()
        expect(totalCents(chosen.proposal!, products)).toBeLessThanOrEqual(result!.budgetCents)
      }
    }
  })
  it("budgets never shrink as the band widens", () => {
    for (const need of NEEDS) {
      const [tight, standard, flexible] = (["tight", "standard", "flexible"] as const).map(band => quizResult(need.id, band, products, bundle)!.budgetCents)
      expect(tight, need.id).toBeLessThanOrEqual(standard)
      expect(standard, need.id).toBeLessThanOrEqual(flexible)
    }
  })
  it("returns null for an unknown need", () => {
    expect(quizResult("nope", "tight", products, bundle)).toBeNull()
  })
})

describe("Decision Verdict", () => {
  const set = (tier: "lowest" | "balanced" | "performance", prices: number[], specs = 0) => ({ tier, items: prices.map((price, i) => mk(`${tier}${i}`, { priceCents: price, specs: Object.fromEntries(Array.from({ length: specs }, (_, k) => [`s${k}`, "x"])) })) })
  it("recommends Balanced when it is close to Saver in price", () => {
    const verdict = decisionVerdict([set("lowest", [5000, 5000], 2), set("balanced", [5500, 5500], 4), set("performance", [9000, 9000], 6)])!
    expect(verdict.recommended).toBe("balanced")
    expect(verdict.reasons.join(" ")).toContain("Balanced costs")
  })
  it("recommends Saver when Balanced is a large price jump", () => {
    const verdict = decisionVerdict([set("lowest", [5000, 5000], 2), set("balanced", [9000, 9000], 2), set("performance", [12000, 12000], 2)])!
    expect(verdict.recommended).toBe("lowest")
  })
  it("recommends Pro only when it is cheap relative to Balanced and records more detail", () => {
    const verdict = decisionVerdict([set("lowest", [5000, 5000], 2), set("balanced", [5200, 5200], 3), set("performance", [5800, 5800], 6)])!
    expect(verdict.recommended).toBe("performance")
  })
  it("handles a Pro setup that is priced below Balanced", () => {
    const verdict = decisionVerdict([set("lowest", [5000, 5000], 2), set("balanced", [8000, 8000], 3), set("performance", [7000, 7000], 5)])!
    expect(["lowest", "performance"]).toContain(verdict.recommended)
    expect(verdict.reasons.join(" ")).toContain("Pro costs")
  })
  it("never claims a performance test and returns null with fewer than two setups", () => {
    const verdict = decisionVerdict([set("lowest", [5000, 5000]), set("balanced", [6000, 6000])])!
    expect(verdict.reasons.at(-1)).toContain("not a performance test")
    expect(decisionVerdict([set("lowest", [5000, 5000])])).toBeNull()
  })
})

describe("Setup Gap Detector", () => {
  it("reports recorded conflicts once and suggests complements the shopper lacks", () => {
    const a = mk("a", { kind: "Laptops", compatibility: { b: "conflict" }, complementaryWith: ["c", "d"] })
    const b = mk("b", { kind: "Docks and hubs" })
    const c = mk("c", { kind: "Mice", priceCents: 2000 })
    const d = mk("d", { kind: "Docks and hubs" }) // same kind as b -> not suggested
    const gaps = setupGaps(["a", "b"], [a, b, c, d])
    expect(gaps.conflicts).toHaveLength(1)
    expect(gaps.suggestions.map(item => item.product.id)).toEqual(["c"])
  })
  it("skips out-of-stock live products and anything that conflicts with the selection", () => {
    const a = mk("a", { complementaryWith: ["x", "y"] })
    const x = mk("x", { kind: "K1", stock: 0 })
    const y = mk("y", { kind: "K2", compatibility: { a: "conflict" } })
    expect(setupGaps(["a"], [a, x, y]).suggestions).toHaveLength(0)
  })
  it("works on the real catalog without throwing", () => {
    const gaps = setupGaps(["a1"], products)
    expect(gaps.suggestions.every(item => item.product.id !== "a1")).toBe(true)
  })
})

describe("Upgrade Finder", () => {
  it("returns pricier same-kind products with the price difference and extra recorded fields", () => {
    const owned = mk("o", { priceCents: 1000, specs: { Battery: "10 h" } })
    const up1 = mk("u1", { priceCents: 2000, specs: { Battery: "20 h", ANC: "Yes" } })
    const up2 = mk("u2", { priceCents: 1500, specs: { Battery: "15 h" } })
    const other = mk("z", { kind: "Other", priceCents: 5000 })
    const cheaper = mk("c", { priceCents: 500 })
    const result = upgradeOptions("o", [owned, up1, up2, other, cheaper])
    expect(result.map(item => item.product.id)).toEqual(["u1", "u2"])
    expect(result[0].priceDeltaCents).toBe(1000)
    expect(result[0].extraSpecKeys).toEqual(["ANC"])
  })
  it("returns nothing for an unknown product", () => {
    expect(upgradeOptions("missing", products)).toEqual([])
  })
})

describe("Deal-breakers", () => {
  it("removes excluded brands, out-of-stock live items and items over the cap", () => {
    const list = [mk("a", { brand: "X" }), mk("b", { brand: "Y", stock: 0 }), mk("c", { brand: "Y", priceCents: 9000 }), mk("d", { brand: "Y" })]
    expect(applyDealBreakers(list, { excludedBrands: ["X"], inStockOnly: true, maxPriceCents: 5000 }).map(item => item.id)).toEqual(["d"])
  })
  it("does not treat sample (synthetic) stock as real stock when in-stock-only is on", () => {
    expect(applyDealBreakers([mk("s", { isSynthetic: true, stock: 50 })], { excludedBrands: [], inStockOnly: true })).toHaveLength(0)
  })
  it("with excluded brands the goal bundle contains none of them", () => {
    const brand = byId("a2").brand
    const pool = applyDealBreakers(products, { excludedBrands: [brand], inStockOnly: false })
    const proposal = tierSetups("Home office for video calls", 100_000_000, pool, bundle).find(setup => setup.proposal)?.proposal
    expect(proposal?.items.every(line => byId(line.productId).brand !== brand)).toBe(true)
  })
})

describe("Spec glossary", () => {
  it("defines standard terms and ignores unknown ones", () => {
    expect(glossaryFor("Noise cancellation", "Hybrid ANC")?.term).toBe("ANC")
    expect(glossaryFor("Multipoint", "2 devices")?.term).toBe("Multipoint")
    expect(glossaryFor("Weight", "250 g")).toBeNull()
  })
})

import { GIFT_RECIPIENTS, giftIdeas, mySetupReport } from "./needs"

describe("Gift Finder", () => {
  it.each(GIFT_RECIPIENTS.map(item => item.id))("recipient '%s': set and singles stay within budget, singles are distinct kinds", recipient => {
    for (const budgetUsd of [60, 150, 400]) {
      const budget = budgetUsd * 100
      const ideas = giftIdeas(recipient, budget, products, bundle)!
      expect(ideas).not.toBeNull()
      if (ideas.set) expect(totalCents(ideas.set, products)).toBeLessThanOrEqual(budget)
      expect(ideas.singles.length).toBeLessThanOrEqual(3)
      expect(ideas.singles.every(item => item.priceCents <= budget)).toBe(true)
      expect(new Set(ideas.singles.map(item => item.kind)).size).toBe(ideas.singles.length)
    }
  })
  it("gives something to buy at a normal budget for every recipient", () => {
    for (const item of GIFT_RECIPIENTS) {
      const ideas = giftIdeas(item.id, 40000, products, bundle)!
      expect(ideas.set !== null || ideas.singles.length > 0, item.id).toBe(true)
    }
  })
  it("returns null for bad input and empty ideas for a tiny budget instead of throwing", () => {
    expect(giftIdeas("nobody", 5000, products, bundle)).toBeNull()
    expect(giftIdeas("calls", 0, products, bundle)).toBeNull()
    expect(giftIdeas("calls", Number.NaN, products, bundle)).toBeNull()
    const tiny = giftIdeas("calls", 100, products, bundle)!
    expect(tiny.set).toBeNull()
    expect(tiny.singles).toEqual([])
  })
  it("a larger budget never shrinks the best gift set", () => {
    const small = giftIdeas("music", 15000, products, bundle)!.setTotalCents ?? 0
    const large = giftIdeas("music", 60000, products, bundle)!.setTotalCents ?? 0
    expect(large).toBeGreaterThanOrEqual(small)
  })
})

describe("My Setup", () => {
  it("ignores unknown and repeated ids", () => {
    const report = mySetupReport(["a1", "a1", "nope"], products)
    expect(report.owned.map(item => item.id)).toEqual(["a1"])
  })
  it("never suggests something the shopper already owns or a kind they already have", () => {
    const report = mySetupReport(["a1", "m1"], products)
    const ownedKinds = new Set(report.owned.map(item => item.kind))
    for (const suggestion of report.gaps.suggestions) {
      expect(report.owned.some(item => item.id === suggestion.product.id)).toBe(false)
      expect(ownedKinds.has(suggestion.product.kind)).toBe(false)
    }
  })
  it("lists at most two upgrades per owned product, all pricier and of the same kind", () => {
    const report = mySetupReport(["a1"], products)
    for (const entry of report.upgrades) {
      expect(entry.options.length).toBeLessThanOrEqual(2)
      for (const option of entry.options) {
        expect(option.product.kind).toBe(entry.owned.kind)
        expect(option.product.priceCents).toBeGreaterThan(entry.owned.priceCents)
      }
    }
  })
  it("is empty for an empty setup", () => {
    const report = mySetupReport([], products)
    expect(report.owned).toEqual([])
    expect(report.gaps.suggestions).toEqual([])
    expect(report.upgrades).toEqual([])
  })
})
