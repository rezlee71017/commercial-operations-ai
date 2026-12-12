#!/usr/bin/env node
/**
 * Validates image references in the Rezalee synthetic catalog.
 * Ensures URLs use supported extensions and that local brand assets exist.
 * Exit 0 on success, 1 on failure.
 */

import { readFileSync, existsSync, readdirSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, "..")
const demoPath = join(root, "src/design/rezalee/data/demo.ts")
const publicDir = join(root, "public")

const EXT_RE = /\.(png|jpe?g|webp|avif)$/i
const UNSPLASH_RE = /^https:\/\/images\.unsplash\.com\/photo-[a-z0-9-]+/i

let failures = 0
function fail(msg) {
  console.error(`FAIL: ${msg}`)
  failures += 1
}
function ok(msg) {
  console.log(`OK: ${msg}`)
}

const requiredLocal = ["brand/rezalee.svg", "favicon.png"]
for (const rel of requiredLocal) {
  const abs = join(publicDir, rel)
  if (!existsSync(abs)) fail(`missing local asset public/${rel}`)
  else ok(`local asset public/${rel}`)
}

const source = readFileSync(demoPath, "utf8")
const imageMatches = [...source.matchAll(/image:\s*["']([^"']+)["']/g)]
const photoFnMatches = [...source.matchAll(/photo\(["']([^"']+)["']/g)]
const ids = new Set()
for (const m of imageMatches) ids.add(m[1])
for (const m of photoFnMatches) ids.add(m[1])

if (ids.size === 0) fail("no image references found in demo.ts")
else ok(`found ${ids.size} unique image id(s) in demo catalog`)

for (const id of ids) {
  if (UNSPLASH_RE.test(`https://images.unsplash.com/${id}`)) continue
  if (!EXT_RE.test(id) && !id.startsWith("photo-")) {
    fail(`unsupported image reference (bad extension or unknown form): ${id}`)
  }
}

function walk(dir, base = "") {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${name.name}` : name.name
    if (name.isDirectory()) walk(join(dir, name.name), rel)
    else if (/\.(png|jpe?g|webp|avif|svg|gif|ico)$/i.test(name.name)) {
      if (!EXT_RE.test(name.name) && !/\.svg$/i.test(name.name) && !/\.ico$/i.test(name.name) && !/\.gif$/i.test(name.name)) {
        fail(`public asset has unsupported extension: ${rel}`)
      }
    }
  }
}
walk(publicDir)

if (failures > 0) {
  console.error(`\n${failures} failure(s)`)
  process.exit(1)
}
console.log("\ncheck-image-manifest: all checks passed")
process.exit(0)
