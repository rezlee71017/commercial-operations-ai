// Curated seed catalog for the Rezalee API. Sample catalog records are flagged isSynthetic by the seed loader. Money is integer cents.

import products from "./products.json"

export const HOME_TECH_CATEGORY = "Smart Home Appliances"

export type RezleeProduct = {
  id: string;
  name: string;
  brand: string;
  category: string;
  kind: string;
  priceCents: number;
  costCents: number;
  stock: number;
  imageUrl: string;
  specs: Record<string, string>;
  strengths: string[];
  limitation: string;
  compatibleWith: string[];
};

export const rezleeCategories: string[] = [
  "Audio & Sound",
  "Mobile & Power",
  "Computing & Workspace",
  "Smart Home & Security",
  "Automotive Gadgets",
  "Travel & Portable Tech",
  "Creator & Photography",
  "Wearables",
  "Networking & Storage",
  "Phones",
  "Tablets",
  "Laptops",
  "Monitors",
  "Gaming",
  HOME_TECH_CATEGORY
];

export const rezleeProducts = products as unknown as RezleeProduct[]
