import { describe, expect, it } from "vitest"
import { resolveRezaleeRoute, routeForStoreView } from "./routes"

describe("Rezalee URL routing", () => {
  it("always resolves the root URL to Discover", () => {
    expect(resolveRezaleeRoute("/")).toEqual({ type: "store", view: "Discover", category: "All", query: "" })
  })

  it("restores shop category and search from the URL", () => {
    expect(resolveRezaleeRoute("/shop", "?category=Phones&query=Novaq&maxPrice=100")).toEqual({ type: "store", view: "Explore", category: "Phones", query: "Novaq", maxPrice: 100 })
  })

  it("resolves product, compare, account and bundle routes", () => {
    expect(resolveRezaleeRoute("/product/ph1")).toEqual({ type: "product", productId: "ph1" })
    expect(resolveRezaleeRoute("/compare")).toEqual({ type: "compare" })
    expect(resolveRezaleeRoute("/account")).toEqual({ type: "account" })
    expect(resolveRezaleeRoute("/bundles")).toEqual({ type: "store", view: "Build a bundle", category: "All" })
  })

  it("maps store views to stable shareable URLs", () => {
    expect(routeForStoreView("Discover")).toBe("/")
    expect(routeForStoreView("Explore")).toBe("/shop")
    expect(routeForStoreView("Build a bundle")).toBe("/bundles")
  })
})
