import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { bundle, products } from "../../data/demo"
import { GiftFinder, MySetupPanel } from "./GiftAndSetup"
import { ProductDetail } from "./ShoppingTools"

describe("gift finder and my setup (server render smoke test)", () => {
  it("gift finder starts with the recipient list and no results", () => {
    const html = renderToStaticMarkup(createElement(GiftFinder, { products, fallback: bundle, onAddProduct: () => true, onAddSet: () => true }))
    expect(html).toContain("Find a gift that fits the person and the budget.")
    expect(html).toContain("A music lover")
    expect(html).not.toContain("Add set to bag")
  })
  it("my setup shows the empty state, then the owned product with its setup check", () => {
    const empty = renderToStaticMarkup(createElement(MySetupPanel, { products, ownedIds: [], onToggleOwned: () => undefined, onOpen: () => undefined }))
    expect(empty).toContain("Nothing here yet")
    const filled = renderToStaticMarkup(createElement(MySetupPanel, { products, ownedIds: ["a1", "ghost-id"], onToggleOwned: () => undefined, onOpen: () => undefined }))
    expect(filled).toContain("You own (1)")
    expect(filled).toContain("Setup check")
    expect(filled).not.toContain("ghost-id")
  })
  it("product detail offers 'I own this' only when the handler is passed, and reflects ownership", () => {
    const product = products.find(item => item.id === "a1")!
    const base = { product, products, onClose: () => undefined, onAddToCart: () => undefined, onOpen: () => undefined, onAskAI: () => undefined }
    expect(renderToStaticMarkup(createElement(ProductDetail, base))).not.toContain("I own this")
    expect(renderToStaticMarkup(createElement(ProductDetail, { ...base, ownedIds: [], onToggleOwned: () => undefined }))).toContain("I own this")
    expect(renderToStaticMarkup(createElement(ProductDetail, { ...base, ownedIds: ["a1"], onToggleOwned: () => undefined }))).toContain("In My Setup")
  })
})
