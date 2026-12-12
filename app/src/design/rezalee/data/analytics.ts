import type { MerchantProduct, Run } from "../types";

export type InventoryCategoryPoint = {
  category: string;
  productCount: number;
  units: number;
  lowStockCount: number;
  outOfStockCount: number;
};

export type InventoryHealthPoint = {
  status: "Healthy" | "Low stock" | "Out of stock";
  products: number;
};

export type RunStatusPoint = {
  status: string;
  count: number;
};

/** Derived only from the current catalog; it is not a sales or demand forecast. */
export function buildInventoryAnalytics(products: MerchantProduct[]) {
  const categories = new Map<string, InventoryCategoryPoint>();
  let totalUnits = 0;
  let lowStockProducts = 0;
  let outOfStockProducts = 0;

  for (const product of products) {
    const current = categories.get(product.category) ?? {
      category: product.category,
      productCount: 0,
      units: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
    };
    current.productCount += 1;
    current.units += Math.max(0, product.stock);
    if (product.stock <= 0) {
      current.outOfStockCount += 1;
      outOfStockProducts += 1;
    } else if (product.stock <= 5) {
      current.lowStockCount += 1;
      lowStockProducts += 1;
    }
    totalUnits += Math.max(0, product.stock);
    categories.set(product.category, current);
  }

  const health: InventoryHealthPoint[] = [
    { status: "Healthy", products: products.filter((p) => p.stock > 5).length },
    { status: "Low stock", products: lowStockProducts },
    { status: "Out of stock", products: outOfStockProducts },
  ];

  return {
    categories: [...categories.values()].sort((a, b) => a.category.localeCompare(b.category)),
    health,
    totals: {
      products: products.length,
      units: totalUnits,
      lowStockProducts,
      outOfStockProducts,
    },
    sourceLabel: "Synthetic catalog snapshot",
  };
}

/** Run counts are operational state counts, not revenue or performance claims. */
export function buildRunStatusAnalytics(runs: Run[]): RunStatusPoint[] {
  const counts = new Map<string, number>();
  for (const run of runs) {
    const label = run.status.replace(/_/g, " ");
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([status, count]) => ({ status, count }))
    .sort((a, b) => a.status.localeCompare(b.status));
}
