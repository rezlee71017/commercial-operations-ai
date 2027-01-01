import { eq, ne } from "drizzle-orm"
import type { SellerSnapshot } from "../core/seller-tools"
import { playbook, simulatedCustomers, type Segment } from "../design/rezalee/data/crm"
import { products as storeProducts } from "../design/rezalee/data/demo"
import { sampleOrders } from "../design/rezalee/data/simulate"
import type { Db } from "./client"
import { demandSummary } from "./demand"
import { sellerDemand } from "./offers"
import { livePromotionOffers } from "./promotions"
import { loadCatalog, loadRules } from "./repo"
import { orderItems, orders } from "./schema"

const kinds = new Map(storeProducts.map(p => [p.id, p.kind]))

/** Everything the seller agent may read, loaded once per question. */
export async function sellerSnapshot(db: Db, now = new Date()): Promise<SellerSnapshot> {
  const [catalog, rules, sales, live, demand, summary] = await Promise.all([
    loadCatalog(db),
    loadRules(db),
    db.select({ orderId: orders.id, productId: orderItems.productId, qty: orderItems.qty, unitPriceCents: orderItems.unitPriceCents, orderTotalCents: orders.totalCents, at: orders.createdAt, synthetic: orders.isSynthetic }).from(orderItems).innerJoin(orders, eq(orders.id, orderItems.orderId)).where(ne(orders.status, "cancelled")),
    livePromotionOffers(db, now),
    sellerDemand(db, kinds),
    demandSummary(db),
  ])
  // Customers do not exist in the database. The CRM screen and the agent use the same seeded simulation.
  const customers = simulatedCustomers(sampleOrders(catalog, now.getTime()), now.getTime())
  return {
    catalog, rules, sales,
    onPromotion: new Set(live.map(o => o.items[0].productId)),
    demand: { shoppers: demand.shoppers, sampleShoppers: demand.sampleShoppers, opportunities: demand.opportunities, missed: summary.missed },
    segments: (Object.keys(playbook) as Segment[]).map(segment => {
      const members = customers.filter(c => c.segment === segment)
      return { segment, customers: members.length, spentCents: members.reduce((sum, c) => sum + c.spentCents, 0), action: playbook[segment].action }
    }),
  }
}
