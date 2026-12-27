import { and, asc, eq, ne, sql } from "drizzle-orm";
import { rezleeProducts } from "../data/rezlee-catalog";
import type { Db } from "./client";
import { communityPosts as posts, communityVotes as votes, orderItems } from "./schema";

const NAMES = ["Sam", "Lina", "Omid", "Nora", "Alex", "Mina", "Jon", "Sara", "Kian", "Eva"];
const OPENERS: Record<number, string> = { 5: "Very happy with it.", 4: "Good overall.", 3: "Does the job.", 2: "Expected more.", 1: "Not for me." };
const QUESTIONS = ["Does it work with my current setup?", "What comes in the box?", "Is it good for daily use?", "How is the build quality?"];

// Sample posts are generated once, marked isSample and shown with a "Sample" label.
export function sampleCommunity(now = Date.now()): (typeof posts.$inferInsert)[] {
  return rezleeProducts.flatMap((p, i) => {
    const at = (days: number) => new Date(now - days * 86_400_000);
    const reviews = Array.from({ length: 2 + (i % 4) }, (_, n) => {
      const seed = (i * 31 + n * 17) % 100;
      const rating = seed < 40 ? 5 : seed < 70 ? 4 : seed < 85 ? 3 : seed < 94 ? 2 : 1;
      const detail = rating >= 4 ? p.strengths[n % p.strengths.length] : p.limitation;
      return { productId: p.id, type: "review", author: NAMES[(i + n * 3) % NAMES.length], rating, body: `${OPENERS[rating]} ${detail}.`.replace(/\.\./g, "."), likes: seed % 23, dislikes: seed % 5, isSample: true, createdAt: at(1 + ((i + n * 29) % 120)) };
    });
    return [...reviews, { productId: p.id, type: "question", author: NAMES[(i + 5) % NAMES.length], body: QUESTIONS[i % QUESTIONS.length], isSample: true, createdAt: at(1 + (i % 60)) }];
  });
}

let seeding: Promise<void> | null = null;
export async function ensureSample(db: Db): Promise<void> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(posts).where(eq(posts.isSample, true));
  if (row.n > 0) return;
  seeding ??= (async () => {
    const rows = sampleCommunity();
    await db.transaction(async (tx) => { for (let i = 0; i < rows.length; i += 200) await tx.insert(posts).values(rows.slice(i, i + 200)); });
  })().finally(() => { seeding = null; });
  await seeding;
}

export async function listPosts(db: Db, productId: string) {
  return db.select().from(posts).where(and(eq(posts.productId, productId), eq(posts.hidden, false), ne(posts.type, "signal"))).orderBy(asc(posts.createdAt)).limit(300);
}

export async function addPost(db: Db, input: { productId: string; parentId?: number; type: "review" | "question" | "reply" | "signal"; author: string; role: "customer" | "seller"; rating?: number; body: string }) {
  if (input.type === "reply") {
    const [parent] = await db.select().from(posts).where(eq(posts.id, input.parentId ?? 0));
    if (!parent || parent.productId !== input.productId) throw new Error("The post you are replying to no longer exists.");
  }
  const [row] = await db.insert(posts).values({ ...input, parentId: input.type === "reply" ? input.parentId : null, rating: input.type === "review" ? input.rating ?? 5 : null }).returning();
  return row;
}

// One vote per visitor and post; voting the same way again removes it.
export async function vote(db: Db, postId: number, visitor: string, value: 1 | -1) {
  await db.transaction(async (tx) => {
    const [post] = await tx.select().from(posts).where(eq(posts.id, postId)).for("update");
    if (!post) return;
    const key = and(eq(votes.postId, postId), eq(votes.visitor, visitor));
    const [old] = await tx.select().from(votes).where(key);
    const next = old?.value === value ? 0 : value;
    await tx.delete(votes).where(key);
    if (next) await tx.insert(votes).values({ postId, visitor, value: next });
    const delta = (v: 1 | -1) => Number(next === v) - Number(old?.value === v);
    await tx.update(posts).set({ likes: post.likes + delta(1), dislikes: post.dislikes + delta(-1) }).where(eq(posts.id, postId));
  });
}

export const hidePost = (db: Db, id: number) => db.update(posts).set({ hidden: true }).where(eq(posts.id, id));

/** Rating, review count and units sold per product. The score pulls small samples toward the store average. */
export async function productStats(db: Db) {
  const ratings = await db.select({ id: posts.productId, count: sql<number>`count(*)::int`, total: sql<number>`sum(${posts.rating})::int` }).from(posts).where(and(eq(posts.type, "review"), eq(posts.hidden, false))).groupBy(posts.productId);
  const sold = await db.select({ id: orderItems.productId, units: sql<number>`sum(${orderItems.qty})::int` }).from(orderItems).groupBy(orderItems.productId);
  const units = new Map(sold.map((s) => [s.id, s.units]));
  const all = ratings.reduce((a, r) => a + r.count, 0);
  const mean = all ? ratings.reduce((a, r) => a + r.total, 0) / all : 0;
  return ratings.filter((r) => r.id).map((r) => ({ id: r.id, count: r.count, avg: r.total / r.count, score: (r.total + 5 * mean) / (r.count + 5), units: units.get(r.id) ?? 0 }));
}

export async function sellerInbox(db: Db) {
  const all = await db.select().from(posts).where(eq(posts.hidden, false));
  const answered = new Set(all.filter((p) => p.type === "reply" && p.role === "seller").map((p) => p.parentId));
  const open = all.filter((p) => (p.type === "question" || (p.type === "review" && (p.rating ?? 5) <= 2)) && !answered.has(p.id))
    .sort((a, b) => Number(a.isSample) - Number(b.isSample) || +b.createdAt - +a.createdAt);
  const signals: Record<string, number> = {};
  for (const s of all) if (s.type === "signal") signals[s.body] = (signals[s.body] ?? 0) + 1;
  return { open: open.slice(0, 20), openCount: open.length, signals };
}
