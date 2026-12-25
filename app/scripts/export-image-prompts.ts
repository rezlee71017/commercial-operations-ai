// Writes docs/image-prompts.json, used by the Colab notebook: npx tsx scripts/export-image-prompts.ts
import { writeFileSync } from "node:fs"
import { products } from "../src/design/rezalee/data/demo"
import { imagePrompt } from "../src/design/rezalee/data/image-prompts"

const items = products.map(p => ({ id: p.id, name: p.name, prompt: imagePrompt(p) }))
writeFileSync("../docs/image-prompts.json", JSON.stringify(items, null, 1) + "\n")
console.log(items.length, "prompts written")
