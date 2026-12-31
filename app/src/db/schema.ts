import { boolean, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, serial } from "drizzle-orm/pg-core";
import type { Evaluation, Proposal } from "../core/types";

// Money columns are integer cents. Every product row says whether it is synthetic demo data.
// Row Level Security is switched ON for every table with no policies: on Supabase this blocks
// the public REST API from reading or writing our tables. Our server connects with the
// database owner role, which is not affected.

export const categories = pgTable("categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
}).enableRLS();

export const products = pgTable("products", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  categoryId: text("category_id")
    .notNull()
    .references(() => categories.id),
  description: text("description").notNull().default(""),
  priceCents: integer("price_cents").notNull(),
  costCents: integer("cost_cents").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isSynthetic: boolean("is_synthetic").notNull().default(true),
  source: text("source").notNull().default("synthetic-demo"),
  brand: text("brand").notNull().default(""),
  kind: text("kind").notNull().default(""),
  imageUrl: text("image_url").notNull().default(""),
  specs: jsonb("specs").$type<Record<string, string>>().notNull().default({}),
  strengths: jsonb("strengths").$type<string[]>().notNull().default([]),
  limitation: text("limitation").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}).enableRLS();

export const inventory = pgTable("inventory", {
  productId: text("product_id")
    .primaryKey()
    .references(() => products.id),
  onHand: integer("on_hand").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}).enableRLS();

// "productId works with compatibleWithId" (for example a case works with one phone)
export const productCompat = pgTable(
  "product_compat",
  {
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    compatibleWithId: text("compatible_with_id")
      .notNull()
      .references(() => products.id),
  },
  (t) => [primaryKey({ columns: [t.productId, t.compatibleWithId] })],
).enableRLS();

// Store-wide settings such as the business rules (key "rules")
export const policies = pgTable("policies", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}).enableRLS();

// One row per workflow run. The proposal and its policy evaluation are stored so that a human
// decision later is made on exactly what was proposed.
export const workflowRuns = pgTable("workflow_runs", {
  id: text("id").primaryKey(),
  request: text("request").notNull(),
  owned: jsonb("owned").$type<string[]>().notNull(),
  mode: text("mode").notNull(), // for example "gemini-tools", "mock-tools"
  status: text("status").notNull(), // running | awaiting_approval | needs_input | rejected_by_policy | failed | executed | rejected | blocked
  proposal: jsonb("proposal").$type<Proposal | null>(),
  evaluation: jsonb("evaluation").$type<Evaluation | null>(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  finishedAt: timestamp("finished_at"),
}).enableRLS();

// Every event the UI showed, in order (survives page refresh)
export const runEvents = pgTable(
  "run_events",
  {
    runId: text("run_id")
      .notNull()
      .references(() => workflowRuns.id),
    seq: integer("seq").notNull(),
    step: text("step").notNull(),
    status: text("status").notNull(),
    at: text("at").notNull(), // ISO time recorded by the workflow
    data: jsonb("data"),
  },
  (t) => [primaryKey({ columns: [t.runId, t.seq] })],
).enableRLS();

// At most one human decision per run
export const approvals = pgTable("approvals", {
  runId: text("run_id")
    .primaryKey()
    .references(() => workflowRuns.id),
  decision: text("decision").notNull(), // approved | rejected
  note: text("note"),
  decidedAt: timestamp("decided_at").notNull().defaultNow(),
}).enableRLS();

// A bundle is a set of products offered together. It is separate from orders: it can be proposed
// by the rules or by the AI chat, approved or rejected, and only later become an order.
// discount_pct always comes from the seller rules (the customer side never sets it).
export const bundles = pgTable("bundles", {
  id: text("id").primaryKey(),
  runId: text("run_id").references(() => workflowRuns.id),
  name: text("name").notNull(),
  scenario: text("scenario").notNull().default(""),
  status: text("status").notNull().default("proposed"), // proposed | approved | rejected | ordered
  source: text("source").notNull().default("rules"), // rules | ai
  subtotalCents: integer("subtotal_cents").notNull(),
  discountPct: doublePrecision("discount_pct").notNull().default(0),
  totalCents: integer("total_cents").notNull(),
  isSynthetic: boolean("is_synthetic").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}).enableRLS();

export const bundleItems = pgTable(
  "bundle_items",
  {
    bundleId: text("bundle_id")
      .notNull()
      .references(() => bundles.id),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    qty: integer("qty").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
  },
  (t) => [primaryKey({ columns: [t.bundleId, t.productId] })],
).enableRLS();

// Customer behaviour signals for the seller analytics (views, searches, compares, misses...).
export const demandEvents = pgTable(
  "demand_events",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    at: timestamp("at").notNull().defaultNow(),
    type: text("type").notNull(), // view | search | compare | add_to_bag | wishlist | ai_recommended | no_result
    productId: text("product_id").references(() => products.id),
    query: text("query"),
    sessionId: text("session_id"),
    isSynthetic: boolean("is_synthetic").notNull().default(false),
    data: jsonb("data"),
  },
  (t) => [
    index("demand_events_type_at_idx").on(t.type, t.at),
    index("demand_events_product_idx").on(t.productId),
  ],
).enableRLS();

// At most one order per run (so approving twice can never create two orders).
// run_id is empty for synthetic history orders, which exist only so the merchant charts have data.
export const orders = pgTable("orders", {
  id: text("id").primaryKey(),
  runId: text("run_id")
    .unique()
    .references(() => workflowRuns.id),
  status: text("status").notNull(),
  subtotalCents: integer("subtotal_cents").notNull(),
  totalCents: integer("total_cents").notNull(),
  discountPct: doublePrecision("discount_pct").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  isSynthetic: boolean("is_synthetic").notNull().default(false),
  source: text("source").notNull().default("workflow"),
  bundleId: text("bundle_id").references(() => bundles.id),
}).enableRLS();

// Prices are copied into the order so later price changes do not rewrite history
export const orderItems = pgTable(
  "order_items",
  {
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    qty: integer("qty").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    unitCostCents: integer("unit_cost_cents").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.productId] })],
).enableRLS();

// Append-only history of what happened and who or what did it
export const auditLog = pgTable("audit_log", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  at: timestamp("at").notNull().defaultNow(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  data: jsonb("data"),
}).enableRLS();
// Reviews, questions, replies, store feedback and "not interested" signals.
export const communityPosts = pgTable("community_posts", {
  id: serial("id").primaryKey(),
  productId: text("product_id").notNull().default(""),
  parentId: integer("parent_id"),
  type: text("type").notNull(),
  author: text("author").notNull(),
  role: text("role").notNull().default("customer"),
  rating: integer("rating"),
  body: text("body").notNull(),
  likes: integer("likes").notNull().default(0),
  dislikes: integer("dislikes").notNull().default(0),
  hidden: boolean("hidden").notNull().default(false),
  isSample: boolean("is_sample").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const communityVotes = pgTable("community_votes", {
  postId: integer("post_id").notNull(),
  visitor: text("visitor").notNull(),
  value: integer("value").notNull(),
}, (t) => [primaryKey({ columns: [t.postId, t.visitor] })]);

// A seller's time-limited discount on chosen products. It reaches shoppers only after approval.
export const promotions = pgTable("promotions", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  productIds: jsonb("product_ids").$type<string[]>().notNull(),
  discountPct: integer("discount_pct").notNull(),
  startsAt: timestamp("starts_at").notNull(),
  endsAt: timestamp("ends_at").notNull(),
  status: text("status").notNull().default("pending"), // pending | approved | rejected | withdrawn
  createdAt: timestamp("created_at").notNull().defaultNow(),
}).enableRLS();
