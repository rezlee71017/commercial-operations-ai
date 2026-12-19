import { describe, expect, it } from "vitest"
import fs from "node:fs"
import path from "node:path"

const PERSIAN_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/
const ALLOW_LIST = new Set([
  "ai-service/app/context_policy.py",
  "ai-service/tests/test_context_policy.py",
  "app/src/design/rezalee/data/english-only-guard.test.ts",
])

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === ".venv") continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if (/\.(ts|tsx|js|jsx|md)$/.test(entry.name)) out.push(full)
  }
  return out
}

describe("English-only UI and data guard", () => {
  it("contains no Persian/Arabic script in UI or user-facing data files", () => {
    const repoRoot = path.resolve(process.cwd(), "..")
    const scanDirs = [
      path.join(repoRoot, "app", "src", "design"),
      path.join(repoRoot, "app", "src", "app"),
      path.join(repoRoot, "app", "src", "components"),
      path.join(repoRoot, "app", "src", "data"),
    ]
    const hits: string[] = []
    for (const dir of scanDirs) {
      for (const file of walk(dir)) {
        const rel = path.relative(repoRoot, file).replace(/\\/g, "/")
        if (ALLOW_LIST.has(rel)) continue
        const lines = fs.readFileSync(file, "utf8").split(/\r?\n/)
        lines.forEach((line, idx) => {
          if (PERSIAN_SCRIPT_RE.test(line)) hits.push(`${rel}:${idx + 1}`)
        })
      }
    }
    expect(hits).toEqual([])
  })
})
