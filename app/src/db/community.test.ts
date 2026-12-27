import { expect, it } from "vitest";
import { createDb } from "./client";
import { addPost, ensureSample, listPosts, productStats, sellerInbox, vote } from "./community";

it("seeds samples once, counts votes per visitor and clears answered questions", async () => {
  const db = await createDb();
  await ensureSample(db);
  const first = (await listPosts(db, "a1")).length;
  await ensureSample(db);
  expect(await listPosts(db, "a1")).toHaveLength(first);
  const q = await addPost(db, { productId: "a1", type: "question", author: "T", role: "customer", body: "Real question?" });
  await vote(db, q.id, "v1", 1);
  expect((await listPosts(db, "a1")).find((p) => p.id === q.id)!.likes).toBe(1);
  await vote(db, q.id, "v1", 1);
  expect((await listPosts(db, "a1")).find((p) => p.id === q.id)!.likes).toBe(0);
  expect((await sellerInbox(db)).open[0].id).toBe(q.id);
  await addPost(db, { productId: "a1", parentId: q.id, type: "reply", author: "Rezalee", role: "seller", body: "Yes." });
  expect((await sellerInbox(db)).open[0].id).not.toBe(q.id);
  expect((await productStats(db)).find((s) => s.id === "a1")!.count).toBeGreaterThan(0);
});
