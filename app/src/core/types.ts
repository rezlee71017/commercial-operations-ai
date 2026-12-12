export type Product = {
  id: string;
  name: string;
  category: string;
  priceCents: number; // selling price, integer cents
  costCents: number; // our purchase cost, integer cents (never sent to the LLM)
  stock: number;
  // ids of main products this item works with. Empty/undefined = no restriction.
  compatibleWith?: string[];
  isSynthetic: boolean; // true = demo data, not real
  // Storefront fields. Optional: the original demo catalog does not have them.
  brand?: string;
  kind?: string;
  imageUrl?: string;
  specs?: Record<string, string>;
  strengths?: string[];
  limitation?: string;
};

export type BundleItem = { productId: string; qty: number };

export type Proposal = {
  items: BundleItem[];
  discountPct: number;
  explanation?: string;
  // The customer's budget as understood by the model, in integer cents. If present, the policy engine enforces it.
  budgetCents?: number;
};

export type BundleDiscountTier = {
  id: string
  minItemCount: number
  minCategoryCount: number
  discountPct: number
}

export type Rules = {
  minMarginPct: number
  maxDiscountPct: number
  /** Optional seller-authored tiers stored in the existing JSONB policy value; no schema migration. */
  bundleDiscountTiers?: BundleDiscountTier[]
};

export type RuleResult = { rule: string; passed: boolean; detail: string };

export type Evaluation = {
  approvable: boolean;
  subtotalCents: number;
  totalCents: number;
  costCents: number;
  marginPct: number;
  results: RuleResult[];
};

export type RunEvent = {
  step: string;
  status: "started" | "ok" | "failed";
  at: string; // ISO time when the event was recorded
  data?: unknown;
};