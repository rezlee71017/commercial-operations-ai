import { describe, expect, it } from "vitest";
import { associationPairs, compatPacks, starterPacks } from "@/core/together";
import { openLocal, seedCatalog } from "./client";
import { demandSummary, loadBaskets, recordDemand, redact } from "./demand";

describe("demand signals and bought together", () => {
  it("records events, masks personal data and ignores unknown products", async () => {
    const h = openLocal();
    await h.migrate();
    await seedCatalog(h.db);
    await recordDemand(h.db, { type: "no_result", query: "Drone me@x.com 09121234567", sessionId: "s" });
    await recordDemand(h.db, { type: "view", productId: "nope", sessionId: "s" });
    const s = await demandSummary(h.db);
    expect(s.total).toBe(2);
    expect(s.missed[0].key).toBe("drone [email] [number]");
    expect(s.viewed).toEqual([]);
    expect((await loadBaskets(h.db)).length).toBeGreaterThan(0);
    await h.close();
  }, 30_000);
  it("finds pairs with lift and builds non-overlapping packs", () => {
    const baskets = [["a", "b", "c"], ["a", "b", "c"], ["a", "b"], ["d"], ["e"], ["d", "e"]];
    expect(associationPairs(baskets)[0]).toMatchObject({ a: "a", b: "b", count: 3 });
    expect(starterPacks(baskets)).toEqual([{ ids: ["a", "b", "c"], orders: 3 }]);
    expect(compatPacks([["a", "b"], ["a", "c"], ["d", "e"]])).toEqual([{ ids: ["a", "b", "c"], orders: 0 }]);
    expect(redact("Under 1500 USD")).toBe("under 1500 usd");
  });
});
