import { describe, expect, it } from "vitest"
import { catalogCsv, parseCatalogCsv } from "./catalog-csv"

describe("catalog CSV",()=>{
  it("parses valid integer-cent catalog rows",()=>{
    expect(parseCatalogCsv("id,priceCents,stock\na1,12900,12",new Set(["a1"]))).toEqual({ok:true,rows:[{id:"a1",priceCents:12900,stock:12}]})
  })
  it("rejects unknown, duplicate and invalid rows",()=>{
    const result=parseCatalogCsv("id,priceCents,stock\na1,12900,12\na1,13000,8\nmissing,12000,4",new Set(["a1"]))
    expect(result.ok).toBe(false)
    if(!result.ok) expect(result.errors).toHaveLength(2)
  })
  it("quotes names with commas and double quotes for export",()=>{
    const csv=catalogCsv([{id:"a1",name:'Headphones, "Studio"',brand:"Acme",category:"Audio",priceCents:12900,costCents:7000,stock:12}])
    expect(csv).toContain('"Headphones, ""Studio"""')
  })
})
