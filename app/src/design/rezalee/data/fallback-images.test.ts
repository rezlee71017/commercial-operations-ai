import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

describe("placeholder art", () => {
  const folder = path.join(process.cwd(), "public/products/fallback")
  it.each(readdirSync(folder))("%s has no unescaped ampersand (the browser would refuse the file)", file => {
    expect(readFileSync(path.join(folder, file), "utf8")).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;|#)/)
  })
})
