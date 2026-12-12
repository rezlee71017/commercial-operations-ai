import type { Product } from "./types";

// What customers may see. The purchase cost never leaves the server.
export type PublicProduct = Pick<
  Product,
  "id" | "name" | "category" | "priceCents" | "stock" | "compatibleWith" | "isSynthetic" | "brand" | "kind" | "imageUrl" | "specs" | "strengths" | "limitation"
>;

export function toPublicProduct(p: Product): PublicProduct {
  const out: PublicProduct = {
    id: p.id,
    name: p.name,
    category: p.category,
    priceCents: p.priceCents,
    stock: p.stock,
    compatibleWith: p.compatibleWith,
    isSynthetic: p.isSynthetic,
  };
  if (p.brand !== undefined) out.brand = p.brand;
  if (p.kind !== undefined) out.kind = p.kind;
  if (p.imageUrl !== undefined) out.imageUrl = p.imageUrl;
  if (p.specs !== undefined) out.specs = p.specs;
  if (p.strengths !== undefined) out.strengths = p.strengths;
  if (p.limitation !== undefined) out.limitation = p.limitation;
  return out;
}