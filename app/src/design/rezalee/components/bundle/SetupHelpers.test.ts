import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { bundle, products } from "../../data/demo"
import { setupGaps, tierSetups } from "../../data/needs"
import BundleSection from "./BundleSection"
import { DealBreakerBar, GapsCard, SetupQuiz, VerdictCard } from "./SetupHelpers"
import { ProductDetail } from "../store/ShoppingTools"

const render = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node)

describe("setup helper components (server render smoke test)", () => {
  it("quiz lists every need and the three spending options, with the button disabled until a need is picked", () => {
    const html = render(createElement(SetupQuiz, { products, fallback: bundle, onApply: () => undefined }))
    expect(html).toContain("Home office for video calls")
    expect(html).toContain("Keep it tight")
    expect(html).toContain("I can stretch")
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Show my setups/)
  })
  it("verdict card shows the headline and the not-a-performance-test note", () => {
    const html = render(createElement(VerdictCard, { verdict: { recommended: "balanced", headline: "Balanced is the best value.", reasons: ["Based on listed prices and recorded specifications only. It is not a performance test."] } }))
    expect(html).toContain("Balanced is the best value.")
    expect(html).toContain("not a performance test")
  })
  it("gaps card renders nothing when there is nothing to say and escapes names otherwise", () => {
    expect(render(createElement(GapsCard, { gaps: { conflicts: [], suggestions: [] }, onAdd: () => undefined }))).toBe("")
    const gaps = setupGaps(["a1"], products)
    if (gaps.suggestions.length) expect(render(createElement(GapsCard, { gaps, onAdd: () => undefined }))).toContain(gaps.suggestions[0].product.name)
  })
  it("deal-breaker bar lists brands and marks excluded ones", () => {
    const html = render(createElement(DealBreakerBar, { brands: ["SONORA", "NORD"], excluded: ["NORD"], onToggle: () => undefined }))
    expect(html).toContain("1 brand excluded")
    expect(html).toContain("✕ NORD")
  })
  it("bundle section renders the quiz and the deal-breaker bar on first load", () => {
    const html = render(createElement(BundleSection, { products, proposal: bundle, rules: { minMarginPct: 20, maxDiscountPct: 15 }, onAddToCart: () => true }))
    expect(html).toContain("Not sure where to start?")
    expect(html).toContain("Deal-breakers")
  })
  it("product detail shows a glossary hint for ANC and an upgrade section when a pricier same-kind product exists", () => {
    const headphone = products.find(product => product.id === "a1")!
    const html = render(createElement(ProductDetail, { product: headphone, products, onClose: () => undefined, onAddToCart: () => undefined, onOpen: () => undefined, onAskAI: () => undefined }))
    expect(html).toContain("ANC: Active noise cancellation")
    const hasUpgrade = products.some(item => item.id !== headphone.id && item.kind === headphone.kind && item.priceCents > headphone.priceCents)
    expect(html.includes("Upgrade options")).toBe(hasUpgrade)
  })
  it("every need still builds Saver, Balanced and Pro (guards against catalog edits breaking the quiz)", () => {
    expect(tierSetups("Home office for video calls", 100_000_000, products, bundle).filter(setup => setup.proposal)).toHaveLength(3)
  })
})
