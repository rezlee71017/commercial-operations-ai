import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import catalog from "../../../data/products.json"
import type { MerchantProduct } from "../types"
import { PARTNERS } from "./ai-skills"
import { checkFit } from "./compatibility"
import { SLOTS } from "./taxonomy"

/**
 * The Python agent uses a port of the website's compatibility rules. These two files keep it honest.
 * After changing the rules on purpose, run: UPDATE_PARITY=1 npm test
 */
const root = resolve(__dirname, "../../../../..")
const files = { rules: resolve(root, "ai-service/app/data/store_rules.json"), fits: resolve(root, "ai-service/tests/fixtures/fit_parity.json") }

// The same shape the storefront builds from /api/products.
const products = catalog.map(p => ({ ...p, complementaryWith: p.compatibleWith, compatibility: Object.fromEntries(p.compatibleWith.map(id => [id, "confirmed" as const])) })) as unknown as MerchantProduct[]

function rules() {
  const kindSlots: Record<string, string> = {}
  for (const slot of SLOTS) for (const kind of slot.kinds) kindSlots[kind] ??= slot.id
  return { kindSlots, slotLabels: Object.fromEntries(SLOTS.map(s => [s.id, s.label])), partners: PARTNERS }
}

function fits() {
  const code = { works: "w", condition: "c", no: "n", independent: "i", unknown: "u" }
  const rows = products.map((a, i) => products.slice(i + 1).map(b => code[checkFit(a, b).state]).join(""))
  const reasons: Array<[string, string, string]> = []
  let seen = 0
  for (let i = 0; i < products.length; i++) for (let j = i + 1; j < products.length; j++) if (seen++ % 97 === 0) reasons.push([products[i].id, products[j].id, checkFit(products[i], products[j]).reason])
  return { ids: products.map(p => p.id), rows, reasons }
}

describe("rules shared with the Python agent", () => {
  it.each([["rules", rules], ["fits", fits]] as const)("%s file matches the website", (key, build) => {
    const value = build()
    if (process.env.UPDATE_PARITY || !existsSync(files[key])) writeFileSync(files[key], `${JSON.stringify(value)}\n`)
    expect(JSON.parse(readFileSync(files[key], "utf8"))).toEqual(value)
  })
})
