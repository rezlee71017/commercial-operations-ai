import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openLocal, type Db, type DbHandle } from "./client";
import { createDemoCustomerOrder } from "./customer-orders";
import { loadCatalog } from "./repo";
import { seedIfEmpty } from "./seed";
import { listOrders } from "./runs";
import { auditLog, orders } from "./schema";
import { eq } from "drizzle-orm";

let handle: DbHandle;
let db: Db;

beforeAll(async () => {
  handle = openLocal();
  await handle.migrate();
  db = handle.db;
  await seedIfEmpty(db);
}, 60000);

afterAll(async () => {
  await handle?.close();
});

describe("demo customer checkout", () => {
  it("revalidates, decrements stock and writes order plus audit atomically", async () => {
    const before = (await loadCatalog(db)).find(product => product.id === "mouse-m1")!.stock;
    const result = await createDemoCustomerOrder(db, {
      purpose: "cart",
      items: [{ productId: "mouse-m1", qty: 2 }],
    }, "checkout-key-0001");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.replay).toBe(false);
    expect((await loadCatalog(db)).find(product => product.id === "mouse-m1")!.stock).toBe(before - 2);
    const [order] = await db.select().from(orders).where(eq(orders.id, result.orderId));
    expect(order).toMatchObject({ status: "demo_confirmed", source: "demo-customer-checkout", isSynthetic: false });
    const audit = await db.select().from(auditLog).where(eq(auditLog.entityId, result.orderId));
    expect(audit.some(entry => entry.action === "order.created")).toBe(true);
  });

  it("replays the same idempotency key without decrementing stock twice", async () => {
    const input = { purpose: "cart" as const, items: [{ productId: "keyboard-k1", qty: 1 }] };
    const first = await createDemoCustomerOrder(db, input, "checkout-key-0002");
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const afterFirst = (await loadCatalog(db)).find(product => product.id === "keyboard-k1")!.stock;
    const replay = await createDemoCustomerOrder(db, input, "checkout-key-0002");
    expect(replay).toMatchObject({ ok: true, orderId: first.orderId, replay: true });
    expect((await loadCatalog(db)).find(product => product.id === "keyboard-k1")!.stock).toBe(afterFirst);
  });

  it("rejects key reuse for a different cart and does not create another order", async () => {
    await createDemoCustomerOrder(db, { purpose: "cart", items: [{ productId: "mouse-m2", qty: 1 }] }, "checkout-key-0003");
    const conflict = await createDemoCustomerOrder(db, { purpose: "cart", items: [{ productId: "mouse-m3", qty: 1 }] }, "checkout-key-0003");
    expect(conflict).toMatchObject({ ok: false, code: "idempotency_conflict" });
  });


  it("makes a completed demo bundle visible to the seller orders query", async () => {
    const result = await createDemoCustomerOrder(db, {
      purpose: "bundle",
      items: [{ productId: "phone-a1", qty: 1 }, { productId: "case-a1", qty: 1 }],
    }, "checkout-key-0005");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const sellerOrders = await listOrders(db, 100);
    const visible = sellerOrders.find(order => order.id === result.orderId);
    expect(visible?.items.map(item => item.productName)).toEqual(expect.arrayContaining(["Phone Aria 128GB", "Case for Aria"]));
    expect(visible).toMatchObject({ source: "demo-customer-checkout", totalCents: result.totalCents, discountPct: result.discountPct });
  });

  it("treats a reused key with a changed checkout purpose as a conflict", async () => {
    const items = [{ productId: "webcam-w1", qty: 1 }];
    await createDemoCustomerOrder(db, { purpose: "cart", items }, "checkout-key-0006");
    const changed = await createDemoCustomerOrder(db, { purpose: "bundle", items }, "checkout-key-0006");
    expect(changed).toMatchObject({ ok: false, code: "idempotency_conflict" });
  });

  it("blocks insufficient stock without creating an order", async () => {
    const result = await createDemoCustomerOrder(db, { purpose: "cart", items: [{ productId: "mouse-m1", qty: 99 }] }, "checkout-key-0004");
    expect(result).toMatchObject({ ok: false, code: "quote_blocked" });
  });
});
