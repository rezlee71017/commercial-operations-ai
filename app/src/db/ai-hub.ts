import { desc, inArray } from "drizzle-orm";
import type { Rules, Proposal } from "../core/types";
import type { Queryable } from "./client";
import { loadCatalog, loadRules } from "./repo";
import { auditLog, orderItems, orders, workflowRuns } from "./schema";

export type AiHubPeriod = 7 | 30 | 90;

type OrderRow = typeof orders.$inferSelect;
type ItemRow = typeof orderItems.$inferSelect;

function percentDelta(current: number, previous: number): number | null {
  return previous === 0 ? null : Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

function sumOrders(rows: OrderRow[], items: ItemRow[]) {
  const ids = new Set(rows.map(order => order.id));
  const orderItemsForPeriod = items.filter(item => ids.has(item.orderId));
  const revenueCents = rows.reduce((sum, order) => sum + order.totalCents, 0);
  const costCents = orderItemsForPeriod.reduce((sum, item) => sum + item.unitCostCents * item.qty, 0);
  const marginCents = revenueCents - costCents;
  return {
    revenueCents,
    costCents,
    marginCents,
    marginPct: revenueCents > 0 ? Math.round((marginCents / revenueCents) * 1000) / 10 : null,
    orderCount: rows.length,
    averageOrderCents: rows.length ? Math.round(revenueCents / rows.length) : 0,
  };
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export async function getAiHubData(db: Queryable, period: AiHubPeriod = 30, now = new Date()) {
  const [allOrders, catalog, rules, runs, audit] = await Promise.all([
    db.select().from(orders).orderBy(desc(orders.createdAt)).limit(5000),
    loadCatalog(db),
    loadRules(db),
    db.select().from(workflowRuns).orderBy(desc(workflowRuns.createdAt)).limit(100),
    db.select().from(auditLog).orderBy(desc(auditLog.at)).limit(40),
  ]);
  const allItems = allOrders.length
    ? await db.select().from(orderItems).where(inArray(orderItems.orderId, allOrders.map(order => order.id)))
    : [];
  // Index order lines once. Bundle co-occurrence should stay linear in the number of
  // recorded lines rather than repeatedly scanning the full 5,000-order item window.
  const itemsByOrder = new Map<string, ItemRow[]>();
  for (const item of allItems) {
    const bucket = itemsByOrder.get(item.orderId) ?? [];
    bucket.push(item);
    itemsByOrder.set(item.orderId, bucket);
  }
  const periodStart = new Date(now.getTime() - period * 86_400_000);
  const previousStart = new Date(now.getTime() - period * 2 * 86_400_000);
  const currentOrders = allOrders.filter(order => order.createdAt >= periodStart && order.createdAt <= now);
  const previousOrders = allOrders.filter(order => order.createdAt >= previousStart && order.createdAt < periodStart);
  const current = sumOrders(currentOrders, allItems);
  const previous = sumOrders(previousOrders, allItems);
  const productById = new Map(catalog.map(product => [product.id, product]));
  const currentIds = new Set(currentOrders.map(order => order.id));
  const currentItems = allItems.filter(item => currentIds.has(item.orderId));
  const orderById = new Map(currentOrders.map(order => [order.id, order]));

  const trendByDay = new Map<string, { revenueCents: number; orders: number }>();
  for (let offset = period - 1; offset >= 0; offset--) {
    const date = new Date(now.getTime() - offset * 86_400_000).toISOString().slice(0, 10);
    trendByDay.set(date, { revenueCents: 0, orders: 0 });
  }
  for (const order of currentOrders) {
    const day = order.createdAt.toISOString().slice(0, 10);
    const value = trendByDay.get(day);
    if (value) {
      value.revenueCents += order.totalCents;
      value.orders += 1;
    }
  }
  const salesTrend = [...trendByDay].map(([date, value]) => ({ date, ...value }));

  const categoryTotals = new Map<string, { revenueCents: number; costCents: number; units: number }>();
  const productTotals = new Map<string, { revenueCents: number; costCents: number; units: number }>();
  const unitsSold = new Map<string, number>();
  for (const item of currentItems) {
    const order = orderById.get(item.orderId);
    if (!order) continue;
    const product = productById.get(item.productId);
    const rawLine = item.unitPriceCents * item.qty;
    const lineRevenue = order.isSynthetic ? rawLine : order.subtotalCents > 0 ? Math.round(rawLine * order.totalCents / order.subtotalCents) : 0;
    const lineCost = item.unitCostCents * item.qty;
    const category = product?.category ?? "Unknown";
    const categoryValue = categoryTotals.get(category) ?? { revenueCents: 0, costCents: 0, units: 0 };
    categoryValue.revenueCents += lineRevenue;
    categoryValue.costCents += lineCost;
    categoryValue.units += item.qty;
    categoryTotals.set(category, categoryValue);
    const productValue = productTotals.get(item.productId) ?? { revenueCents: 0, costCents: 0, units: 0 };
    productValue.revenueCents += lineRevenue;
    productValue.costCents += lineCost;
    productValue.units += item.qty;
    productTotals.set(item.productId, productValue);
    unitsSold.set(item.productId, (unitsSold.get(item.productId) ?? 0) + item.qty);
  }

  const revenueByCategory = [...categoryTotals].map(([category, value]) => ({
    category,
    revenueCents: value.revenueCents,
    marginCents: value.revenueCents - value.costCents,
    marginPct: value.revenueCents > 0 ? Math.round(((value.revenueCents - value.costCents) / value.revenueCents) * 1000) / 10 : null,
    units: value.units,
  })).sort((a, b) => b.revenueCents - a.revenueCents);
  const productMargins = [...productTotals].map(([productId, value]) => ({
    productId,
    name: productById.get(productId)?.name ?? productId,
    category: productById.get(productId)?.category ?? "Unknown",
    revenueCents: value.revenueCents,
    marginCents: value.revenueCents - value.costCents,
    marginPct: value.revenueCents > 0 ? Math.round(((value.revenueCents - value.costCents) / value.revenueCents) * 1000) / 10 : null,
    units: value.units,
  })).filter(item => item.marginPct !== null);
  const topProducts = [...productMargins].sort((a, b) => (b.marginPct ?? 0) - (a.marginPct ?? 0)).slice(0, 5);
  const bottomProducts = [...productMargins].sort((a, b) => (a.marginPct ?? 0) - (b.marginPct ?? 0)).slice(0, 5);

  const categoryStocks = new Map<string, number[]>();
  for (const product of catalog) categoryStocks.set(product.category, [...(categoryStocks.get(product.category) ?? []), product.stock]);
  const inventoryHealth = catalog.map(product => {
    const dailyUnits = (unitsSold.get(product.id) ?? 0) / period;
    const daysCover = dailyUnits > 0 ? Math.round(product.stock / dailyUnits * 10) / 10 : null;
    const categoryMedianStock = median(categoryStocks.get(product.category) ?? []);
    const risk = product.stock <= 0 ? "out_of_stock" : product.stock <= 5 ? "low_stock" : categoryMedianStock > 0 && product.stock > categoryMedianStock * 2 ? "relative_overstock" : "healthy";
    return { productId: product.id, name: product.name, category: product.category, stock: product.stock, unitsSold: unitsSold.get(product.id) ?? 0, daysCover, risk };
  });
  const abcRows = [...productMargins].sort((a, b) => b.revenueCents - a.revenueCents);
  const totalProductRevenue = abcRows.reduce((sum, product) => sum + product.revenueCents, 0);
  let cumulativeRevenue = 0;
  const abcClassification = abcRows.map(product => {
    cumulativeRevenue += product.revenueCents;
    const sharePct = totalProductRevenue > 0 ? cumulativeRevenue / totalProductRevenue * 100 : 100;
    return { productId: product.productId, name: product.name, revenueCents: product.revenueCents, cumulativeSharePct: Math.round(sharePct * 10) / 10, class: sharePct <= 80 ? "A" : sharePct <= 95 ? "B" : "C" };
  });

  const multiItemOrders = currentOrders.filter(order => new Set((itemsByOrder.get(order.id) ?? []).map(item => item.productId)).size > 1);
  const bundlePairs = new Map<string, { name: string; orders: number }>();
  for (const order of multiItemOrders) {
    const ids = [...new Set((itemsByOrder.get(order.id) ?? []).map(item => item.productId))].sort();
    for (let index = 0; index < ids.length; index += 1) {
      for (let next = index + 1; next < ids.length; next += 1) {
        const key = `${ids[index]}::${ids[next]}`;
        const name = `${productById.get(ids[index])?.name ?? ids[index]} + ${productById.get(ids[next])?.name ?? ids[next]}`;
        const value = bundlePairs.get(key) ?? { name, orders: 0 };
        value.orders += 1;
        bundlePairs.set(key, value);
      }
    }
  }
  const bundlePerformance = {
    orderCount: multiItemOrders.length,
    revenueCents: multiItemOrders.reduce((sum, order) => sum + order.totalCents, 0),
    syntheticOrderCount: multiItemOrders.filter(order => order.isSynthetic).length,
    topPairs: [...bundlePairs.values()].sort((a, b) => b.orders - a.orders).slice(0, 5),
  };

  const pendingRuns = runs.filter(run => run.status === "awaiting_approval" && run.proposal).map(run => ({
    id: run.id,
    request: run.request,
    createdAt: run.createdAt.toISOString(),
    proposal: run.proposal as Proposal,
    evaluation: run.evaluation,
  }));
  const activity = audit.map(entry => ({ id: entry.id, at: entry.at.toISOString(), actor: entry.actor, action: entry.action, entityType: entry.entityType, entityId: entry.entityId }));
  const lastSevenDays = salesTrend.slice(-7);
  const trailingSevenRevenue = lastSevenDays.reduce((sum, day) => sum + day.revenueCents, 0);
  const forecast = lastSevenDays.some(day => day.orders > 0)
    ? { nextSevenDaysRevenueCents: Math.round(trailingSevenRevenue / 7 * 7), method: "Estimated: trailing 7-calendar-day revenue divided by 7, multiplied by 7. No seasonality or demand model." }
    : null;
  const catalogEconomics = catalog.map(product => ({ productId: product.id, name: product.name, priceCents: product.priceCents, costCents: product.costCents }));
  const dataQuality = {
    currentPeriodOrderCount: currentOrders.length,
    syntheticOrderCount: currentOrders.filter(order => order.isSynthetic).length,
    demoCustomerOrderCount: currentOrders.filter(order => order.source === "demo-customer-checkout").length,
    workflowOrderCount: currentOrders.filter(order => order.source === "workflow").length,
    syntheticCatalog: catalog.length > 0 && catalog.every(product => product.isSynthetic),
    syntheticCatalogProductCount: catalog.filter(product => product.isSynthetic).length,
    catalogProductCount: catalog.length,
    orderHistoryCapped: allOrders.length === 5000,
    workflowRunsCapped: runs.length === 100,
    auditHistoryCapped: audit.length === 40,
    auditHistoryReturned: audit.length,
  };

  return {
    period,
    generatedAt: now.toISOString(),
    current,
    previous,
    deltas: {
      revenuePct: percentDelta(current.revenueCents, previous.revenueCents),
      ordersPct: percentDelta(current.orderCount, previous.orderCount),
      marginPoints: current.marginPct === null || previous.marginPct === null ? null : Math.round((current.marginPct - previous.marginPct) * 10) / 10,
      averageOrderPct: percentDelta(current.averageOrderCents, previous.averageOrderCents),
    },
    salesTrend,
    revenueByCategory,
    topProducts,
    bottomProducts,
    inventoryHealth,
    abcClassification,
    bundlePerformance,
    recommendationQueue: pendingRuns,
    activity,
    forecast,
    catalogEconomics,
    rules: rules as Rules,
    dataQuality,
  };
}

export type AiHubData = Awaited<ReturnType<typeof getAiHubData>>;
