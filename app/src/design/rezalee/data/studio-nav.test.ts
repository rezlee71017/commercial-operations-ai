import { describe, expect, it } from "vitest"
import { pathForTab, sectionOf, sections, tabForPath } from "./studio-nav"

describe("seller navigation", () => {
  it("has six sections and places every view exactly once", () => {
    expect(sections).toHaveLength(6)
    const tabs = sections.flatMap(s => [...s.tabs])
    expect(new Set(tabs).size).toBe(tabs.length)
    for (const tab of tabs) expect(tabForPath(pathForTab(tab))).toBe(tab)
  })

  it("keeps every address of the twelve old tabs working", () => {
    const old = { "": "Overview", products: "Products", orders: "Orders", customers: "Customers", feedback: "Feedback", demand: "Demand", bundles: "Bundles", promotions: "Promotions", approvals: "Approvals", analytics: "Analytics", rules: "Rules", settings: "Settings" }
    for (const [slug, tab] of Object.entries(old)) expect(tabForPath(slug ? `/studio/${slug}` : "/studio")).toBe(tab)
    expect(sectionOf("Approvals").id).toBe("Intelligence")
    expect(tabForPath("/studio/unknown")).toBe("Overview")
  })
})
