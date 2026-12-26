import { describe, expect, it } from "vitest"
import { categories, products, defaultRules, bundle, checkProposal } from "./demo"

describe("Rezalee catalog", () => {
  it("has unique ids and sane money/stock values", () => {
    const ids = new Set(products.map(p => p.id))
    expect(ids.size).toBe(products.length)
    for (const p of products) {
      expect(Number.isInteger(p.priceCents) && p.priceCents > 0, p.id).toBe(true)
      expect(Number.isInteger(p.costCents) && p.costCents > 0, p.id).toBe(true)
      expect(Number.isInteger(p.stock) && p.stock >= 0, p.id).toBe(true)
      expect(p.isSynthetic, p.id).toBe(true)
    }
  })

  it("only references products that exist", () => {
    const ids = new Set(products.map(p => p.id))
    for (const p of products) {
      for (const other of [...p.compatibleWith, ...p.complementaryWith, ...Object.keys(p.compatibility)]) {
        expect(ids.has(other), `${p.id} -> ${other}`).toBe(true)
      }
    }
  })

  it("covers every declared category and nothing else", () => {
    const declared = new Set<string>(categories)
    const used = new Set(products.map(p => p.category))
    for (const c of used) expect(declared.has(c), c).toBe(true)
    expect(used.size).toBeGreaterThanOrEqual(12)
  })

  it("assigns a local category illustration to every catalog item without a credited product image", () => {
    for (const product of products) expect(product.imageUrl.startsWith("/products/"), product.id).toBe(true)
  })


  it("keeps every compatibility relation inside the catalog", () => {
    const ids = new Set(products.map(product => product.id))
    for (const product of products) for (const compatibleId of product.compatibleWith) expect(ids.has(compatibleId), `${product.id} -> ${compatibleId}`).toBe(true)
  })

  it("contains 160 electronics models and 20 connected appliances", () => {
    expect(products).toHaveLength(180)
    expect(products.filter(product => product.category === "Phones")).toHaveLength(16)
    expect(products.filter(product => product.category === "Tablets")).toHaveLength(10)
    expect(products.filter(product => product.category === "Laptops")).toHaveLength(12)
  })


  it("links phones, tablets, laptops, monitors and accessories through declared compatibility", () => {
    const byId = new Map(products.map(product => [product.id, product]))
    expect(byId.get("ph1")?.compatibleWith).toEqual(expect.arrayContaining(["m1", "m3", "a4"]))
    expect(byId.get("tb1")?.compatibleWith).toContain("ac14")
    expect(byId.get("lp1")?.compatibleWith).toEqual(expect.arrayContaining(["ac1", "ac13", "mn1"]))
    expect(byId.get("ac8")?.compatibleWith).toContain("mn1")
  })

  it("has category-specific specifications for the new device families", () => {
    for (const product of products.filter(item => item.category === "Phones")) {
      for (const key of ["Display", "Chipset", "RAM", "Storage", "Battery", "Main camera", "Weight"]) expect(product.specs[key], `${product.id}.${key}`).toBeTruthy()
    }
    for (const product of products.filter(item => item.category === "Tablets")) {
      for (const key of ["Display", "Chipset", "RAM", "Storage", "Battery", "Resolution", "Weight"]) expect(product.specs[key], `${product.id}.${key}`).toBeTruthy()
    }
    for (const product of products.filter(item => item.category === "Laptops")) {
      for (const key of ["Display", "Processor", "RAM", "Storage", "Graphics", "Battery", "Weight"]) expect(product.specs[key], `${product.id}.${key}`).toBeTruthy()
    }
  })


  it("does not embed price or stock claims in product strengths or limitations", () => {
    for (const product of products) {
      const copy = [product.name, product.brand, product.category, product.kind, ...Object.values(product.specs), ...product.strengths, product.limitation].join(" ")
      expect(copy, product.id).not.toMatch(/\$\s?\d|out of stock|\b\d+\s+in stock|\blow stock\b/i)
    }
  })

  it("the published bundle passes the default commercial policy", () => {
    expect(checkProposal(bundle, defaultRules, products).every(c => c.passed)).toBe(true)
  })
})
