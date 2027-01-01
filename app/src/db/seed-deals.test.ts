import { describe, expect, it } from "vitest";
import { buildCustomerQuote } from "../core/customer-quote";
import { createDb } from "./client";
import { liveOffers } from "./offers";
import { loadCatalog, loadRules } from "./repo";
import { seedStoreDeals } from "./seed-deals";
import { seedRezleeIfEmpty } from "./seed-rezlee";

describe("starting store discounts", () => {
  it("discounts most in-stock products once, within the rules, and every pack can be bought", async () => {
    const db = await createDb();
    await seedRezleeIfEmpty(db);
    expect(await seedStoreDeals(db)).toBe(true);
    expect(await seedStoreDeals(db)).toBe(false);
    const [offers, catalog, rules] = await Promise.all([liveOffers(db), loadCatalog(db), loadRules(db)]);
    const discounted = new Set(offers.flatMap((o) => o.items.map((i) => i.productId)));
    expect(discounted.size / catalog.filter((p) => p.stock > 0).length).toBeGreaterThan(0.65);
    const packs = offers.filter((o) => !o.repeat);
    expect(packs.length).toBeGreaterThanOrEqual(3);
    for (const offer of offers) expect(offer.discountPct).toBeLessThanOrEqual(rules.maxDiscountPct);
    for (const pack of packs) {
      const quote = buildCustomerQuote({ items: pack.items, purpose: "bundle" }, catalog, rules, offers);
      expect(quote.status).toBe("validated");
      expect(quote.totalCents).toBeLessThan(quote.subtotalCents);
    }
  });
});
