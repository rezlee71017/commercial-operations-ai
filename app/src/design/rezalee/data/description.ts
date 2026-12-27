import type { MerchantProduct } from "../types"

/** A plain description built only from the recorded fields, so it cannot claim anything the specs do not say. */
export function describe(p: Pick<MerchantProduct, "name" | "brand" | "kind" | "specs" | "strengths" | "limitation">): string {
  const specs = Object.entries(p.specs).slice(0, 4).map(([key, value]) => `${key.toLowerCase()} ${value}`).join(", ")
  return [`${p.name} by ${p.brand}, listed under ${p.kind.toLowerCase()}.`, specs && `Key details: ${specs}.`, p.strengths[0] && `Why pick it: ${p.strengths.join("; ")}.`, p.limitation && `Keep in mind: ${p.limitation}.`].filter(Boolean).join(" ").replace(/\.\./g, ".")
}
