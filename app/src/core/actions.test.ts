import { describe, expect, it } from "vitest";
import { buildActions, maxAllowedDiscount, type SaleLine } from "./actions";
import type { Product, Rules } from "./types";
import { defaultRules, seedProducts } from "../data/seed-data";

const rules: Rules = defaultRules;
const make = (id: string, stock: number): Product => ({ ...seedProducts[0], id, name: id, priceCents: 10000, costCents: 5000, stock });
const at = (daysAgo: number) => new Date(Date.UTC(2026, 5, 30) - daysAgo * 86_400_000);
const sales: SaleLine[] = Array.from({ length: 40 }, (_, i) => ({ productId: "fast", qty: 1, at: at(i), synthetic: true }));

describe("seller actions", () => {
  const report = buildActions([make("fast", 2), make("idle", 40), make("fine", 100)], [...sales, { productId: "fine", qty: 5, at: at(1), synthetic: false }], rules);

  it("asks to restock what is running out and to move what does not sell", () => {
    expect(report.actions.map(a => a.id)).toEqual(["restock:fast", "clearance:idle"]);
    expect(report.actions[0].qty).toBeGreaterThan(20);
    expect(report.dataThrough).toBe("2026-06-30");
    expect(report.syntheticShare).toBeGreaterThan(0.9);
  });

  it("never suggests a discount below the margin rule", () => {
    const pct = report.actions[1].discountPct!;
    const price = 10000 * (1 - pct / 100);
    expect(((price - 5000) / price) * 100).toBeGreaterThanOrEqual(rules.minMarginPct);
    expect(maxAllowedDiscount({ priceCents: 10000, costCents: 9900 }, rules)).toBe(0);
  });

  it("does not reorder a product that sold once", () => {
    const one: SaleLine[] = [...sales, { productId: "rare", qty: 1, at: at(20), synthetic: true }];
    expect(buildActions([make("rare", 3)], one, rules).actions).toEqual([]);
  });

  it("has nothing to say without history, and hides decided actions", () => {
    expect(buildActions([make("idle", 40)], [], rules).actions).toEqual([]);
    expect(buildActions([make("fast", 2)], sales, rules, new Set(["restock:fast"])).actions).toEqual([]);
  });
});
