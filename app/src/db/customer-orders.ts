import { createHash } from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import type { CustomerQuoteInput } from "../core/customer-quote";
import { buildCustomerQuote } from "../core/customer-quote";
import type { Db } from "./client";
import { liveOffers } from "./offers";
import { loadCatalog, loadRules } from "./repo";
import { auditLog, inventory, orderItems, orders } from "./schema";

export type CustomerOrderResult =
  | { ok: true; orderId: string; totalCents: number; discountPct: number; replay: boolean }
  | { ok: false; code: "quote_blocked" | "stock_changed" | "idempotency_conflict"; message: string };

class StockChangedError extends Error {}

function orderIdFor(key: string): string {
  return `demo_${createHash("sha256").update(key).digest("hex").slice(0, 24)}`;
}

function normalizeItems(items: Array<{ productId: string; qty: number }>): string {
  const totals = new Map<string, number>();
  for (const item of items) totals.set(item.productId, (totals.get(item.productId) ?? 0) + item.qty);
  return [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([productId, qty]) => `${productId}:${qty}`).join("|");
}

function requestFingerprint(input: CustomerQuoteInput): string {
  return createHash("sha256").update(JSON.stringify({
    items: normalizeItems(input.items),
    purpose: input.purpose,
    budgetCents: input.budgetCents ?? null,
  })).digest("hex");
}

function sameRequest(stored: unknown, input: CustomerQuoteInput, existingItems: Array<{ productId: string; qty: number }>): boolean {
  if (typeof stored === "object" && stored !== null && "idempotencyFingerprint" in stored) {
    return stored.idempotencyFingerprint === requestFingerprint(input);
  }
  return normalizeItems(existingItems) === normalizeItems(input.items);
}

/** Demo-only order placement. No payment is collected. Stock, order rows and audit are one transaction. */
export async function createDemoCustomerOrder(
  db: Db,
  input: CustomerQuoteInput,
  idempotencyKey: string,
): Promise<CustomerOrderResult> {
  const orderId = orderIdFor(idempotencyKey);
  try {
    return await db.transaction(async tx => {
      const [existing] = await tx.select().from(orders).where(eq(orders.id, orderId));
      if (existing) {
        const existingItems = await tx.select({ productId: orderItems.productId, qty: orderItems.qty })
          .from(orderItems).where(eq(orderItems.orderId, orderId));
        const [audit] = await tx.select({ data: auditLog.data }).from(auditLog)
          .where(and(eq(auditLog.entityId, orderId), eq(auditLog.action, "order.created")));
        if (!sameRequest(audit?.data, input, existingItems)) {
          return { ok: false, code: "idempotency_conflict", message: "This checkout key was already used for a different checkout request." };
        }
        return { ok: true, orderId, totalCents: existing.totalCents, discountPct: existing.discountPct, replay: true };
      }

      const [catalog, rules, offers] = await Promise.all([loadCatalog(tx), loadRules(tx), liveOffers(tx)]);
      const quote = buildCustomerQuote(input, catalog, rules, offers);
      if (quote.status !== "validated") {
        return { ok: false, code: "quote_blocked", message: "The current catalog, stock or seller rules no longer validate this checkout." };
      }

      const inserted = await tx.insert(orders).values({
        id: orderId,
        runId: null,
        status: "demo_confirmed",
        subtotalCents: quote.subtotalCents,
        totalCents: quote.totalCents,
        discountPct: quote.sellerDiscount.appliedPct,
        isSynthetic: false,
        source: "demo-customer-checkout",
      }).onConflictDoNothing().returning({ id: orders.id });
      if (inserted.length === 0) {
        const [concurrent] = await tx.select().from(orders).where(eq(orders.id, orderId));
        const concurrentItems = await tx.select({ productId: orderItems.productId, qty: orderItems.qty })
          .from(orderItems).where(eq(orderItems.orderId, orderId));
        const [concurrentAudit] = await tx.select({ data: auditLog.data }).from(auditLog)
          .where(and(eq(auditLog.entityId, orderId), eq(auditLog.action, "order.created")));
        if (concurrent && sameRequest(concurrentAudit?.data, input, concurrentItems)) {
          return { ok: true, orderId, totalCents: concurrent.totalCents, discountPct: concurrent.discountPct, replay: true };
        }
        return { ok: false, code: "idempotency_conflict", message: "This checkout key was concurrently used for another cart." };
      }

      const byId = new Map(catalog.map(product => [product.id, product]));
      const quantities = new Map<string, number>();
      for (const line of input.items) quantities.set(line.productId, (quantities.get(line.productId) ?? 0) + line.qty);
      for (const [productId, qty] of [...quantities].sort(([a], [b]) => a.localeCompare(b))) {
        const updated = await tx.update(inventory)
          .set({ onHand: sql`${inventory.onHand} - ${qty}`, updatedAt: new Date() })
          .where(and(eq(inventory.productId, productId), gte(inventory.onHand, qty)))
          .returning({ productId: inventory.productId });
        if (updated.length === 0) throw new StockChangedError(`Stock changed for ${productId}`);
      }

      await tx.insert(orderItems).values([...quantities].map(([productId, qty]) => ({
        orderId,
        productId,
        qty,
        unitPriceCents: byId.get(productId)!.priceCents,
        unitCostCents: byId.get(productId)!.costCents,
      })));
      await tx.insert(auditLog).values({
        actor: "demo-customer",
        action: "order.created",
        entityType: "order",
        entityId: orderId,
        data: {
          demo: true,
          source: "demo-customer-checkout",
          idempotencyFingerprint: requestFingerprint(input),
          items: [...quantities].map(([productId, qty]) => ({ productId, qty })),
          subtotalCents: quote.subtotalCents,
          totalCents: quote.totalCents,
          discountPct: quote.sellerDiscount.appliedPct,
          sellerRuleReason: quote.sellerDiscount.reason,
        },
      });
      return { ok: true, orderId, totalCents: quote.totalCents, discountPct: quote.sellerDiscount.appliedPct, replay: false };
    });
  } catch (error) {
    if (error instanceof StockChangedError) {
      return { ok: false, code: "stock_changed", message: "Stock changed during checkout. Refresh the quote and try again." };
    }
    throw error;
  }
}
