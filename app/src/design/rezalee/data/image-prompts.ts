import type { MerchantProduct } from "../types"

/** One look for the whole store: square studio photo on a warm, varied surface. */
export const BACKDROPS = [
  "a pale travertine stone slab, warm beige wall",
  "natural oatmeal linen fabric, soft folds",
  "a matte terracotta plinth, terracotta backdrop",
  "light oak wood with fine grain, cream wall",
  "a pale powder-blue paper sweep",
  "a sand-coloured concrete block, sage-grey wall",
  "dark walnut wood, deep forest-green backdrop",
  "rough white plaster surface, peach-coloured wall",
]
const VISUAL_SPECS = /finish|colou?r|size|display|design|form|layout|weight|type|channels|material|length|shape|axes/i

const NOUNS: Record<string, string> = {
  Mice: "computer mouse", "Gaming mice": "gaming computer mouse", TVs: "flat-screen television", Cameras: "compact digital camera",
  Earbuds: "pair of wireless earbuds with charging case", Headphones: "pair of over-ear headphones", Controllers: "wireless game controller",
  Consoles: "video game console", Cables: "coiled cable with both connectors visible", Storage: "external storage drive or memory card",
}
const noun = (p: Pick<MerchantProduct, "kind" | "specs">) => p.specs.Part ?? NOUNS[p.kind] ?? p.kind.toLowerCase().replace(/ies$/, "y").replace(/s$/, "")

export function imagePrompt(product: Pick<MerchantProduct, "id" | "name" | "kind" | "specs">): string {
  const hash = [...product.id].reduce((sum, char) => sum * 31 + char.charCodeAt(0), 7)
  const cues = Object.entries(product.specs).filter(([key]) => VISUAL_SPECS.test(key)).slice(0, 3).map(([key, value]) => `${key.toLowerCase()}: ${value}`).join(", ")
  return [
    `Square 1:1 studio product photograph. A single ${noun(product)}, modern consumer electronics design, realistic materials and accurate proportions.`,
    cues ? `Visible features: ${cues}.` : "",
    `Set on ${BACKDROPS[hash % BACKDROPS.length]}.`,
    "Soft directional window light, gentle natural shadow, photorealistic, one product centred and fully visible with margin around it.",
    "No logos, no brand marks, no text, no watermark, no people, no hands.",
  ].filter(Boolean).join(" ")
}
