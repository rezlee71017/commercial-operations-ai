import { eq } from "drizzle-orm";
import { maxAllowedDiscount } from "../core/actions";
import { offerId, bestDiscount } from "../core/opportunities";
import type { Product } from "../core/types";
import type { Db } from "./client";
import { loadCatalog, loadRules } from "./repo";
import { auditLog, bundleItems, bundles, promotions } from "./schema";

const MARK = "seed.deals";
const YEAR = 365 * 86_400_000;

/**
 * Starting discounts for the demo store: sales on most products and a few ready packs.
 * Every percentage passes the store's margin and cap rules. Runs once; the seller can withdraw any of them.
 */
export async function seedStoreDeals(db: Db, now = new Date()): Promise<boolean> {
  return db.transaction(async (tx) => {
    const done = await tx.select({ id: auditLog.id }).from(auditLog).where(eq(auditLog.action, MARK)).limit(1);
    if (done.length) return false;
    const [catalog, rules] = await Promise.all([loadCatalog(tx), loadRules(tx)]);
    const sellable = catalog.filter((p) => p.stock > 0);

    // Packs first: their products get no single sale, so the pack price is a real extra saving.
    const packed = new Set<string>();
    const packs: Array<{ name: string; items: Product[]; pct: number }> = [];
    const usedCategories = new Map<string, number>();
    for (const main of [...sellable].sort((a, b) => b.priceCents - a.priceCents)) {
      if (packs.length >= 6) break;
      if (packed.has(main.id) || (usedCategories.get(main.category) ?? 0) >= 2) continue;
      const extras = sellable
        .filter((p) => p.id !== main.id && !packed.has(p.id) && p.priceCents < main.priceCents &&
          (main.compatibleWith?.includes(p.id) || p.compatibleWith?.includes(main.id)))
        .slice(0, 2);
      if (extras.length < 2) continue;
      const items = [main, ...extras];
      const pct = bestDiscount(items.map((p) => ({ productId: p.id, qty: 1 })), catalog, rules, 15)?.pct ?? 0;
      if (pct < 5) continue;
      items.forEach((p) => packed.add(p.id));
      usedCategories.set(main.category, (usedCategories.get(main.category) ?? 0) + 1);
      packs.push({ name: `${main.name} complete set`, items, pct });
    }

    // Sales on about three of every four other products, in three steps.
    const byPct = new Map<number, string[]>();
    sellable.filter((p) => !packed.has(p.id)).forEach((p, i) => {
      if (i % 4 === 3) return;
      const wanted = [15, 10, 5][i % 4];
      const pct = Math.min(wanted, maxAllowedDiscount(p, rules));
      if (pct >= 3) byPct.set(pct, [...(byPct.get(pct) ?? []), p.id]);
    });

    const startsAt = new Date(now.getTime() - 86_400_000);
    const endsAt = new Date(now.getTime() + YEAR);
    for (const [pct, productIds] of byPct) {
      await tx.insert(promotions).values({ id: `promo_demo_${pct}`, name: `Store sale ${pct}%`, productIds, discountPct: pct, startsAt, endsAt, status: "approved" }).onConflictDoNothing();
    }
    for (const pack of packs) {
      const items = pack.items.map((p) => ({ productId: p.id, qty: 1 }));
      const id = offerId(items);
      const subtotal = pack.items.reduce((sum, p) => sum + p.priceCents, 0);
      await tx.insert(bundles).values({ id, name: pack.name, source: "demand", status: "approved", isSynthetic: true, discountPct: pack.pct, subtotalCents: subtotal, totalCents: Math.round((subtotal * (100 - pack.pct)) / 100) }).onConflictDoNothing();
      await tx.insert(bundleItems).values(pack.items.map((p) => ({ bundleId: id, productId: p.id, qty: 1, unitPriceCents: p.priceCents }))).onConflictDoNothing();
    }
    await tx.insert(auditLog).values({ actor: "demo-seed", action: MARK, entityType: "store", entityId: "deals", data: { packs: packs.length, salePercents: [...byPct.keys()] } });
    return true;
  });
}
