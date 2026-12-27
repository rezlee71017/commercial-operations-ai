import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, serverError } from "@/api/http";
import { requireOperator } from "@/api/operator-auth";
import { clientKey, createRateLimiter } from "@/api/rate-limit";
import { getDb } from "@/db/client";
import { addPost, ensureSample, hidePost, listPosts, productStats, sellerInbox, vote } from "@/db/community";

export const dynamic = "force-dynamic";
const allow = createRateLimiter(30, 60_000);
const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("post"), productId: z.string().max(20), parentId: z.number().int().optional(), type: z.enum(["review", "question", "reply", "signal"]), author: z.string().trim().min(1).max(40), asSeller: z.boolean().optional(), rating: z.number().int().min(1).max(5).optional(), body: z.string().trim().min(2).max(600) }),
  z.object({ action: z.literal("vote"), postId: z.number().int(), visitor: z.string().min(4).max(60), value: z.union([z.literal(1), z.literal(-1)]) }),
  z.object({ action: z.literal("hide"), postId: z.number().int() }),
]);

export async function GET(req: Request) {
  try {
    const query = new URL(req.url).searchParams;
    if (query.has("inbox")) { const denied = requireOperator(req); if (denied) return denied; }
    const db = await getDb();
    await ensureSample(db);
    if (query.has("inbox")) return NextResponse.json(await sellerInbox(db));
    if (query.has("stats")) return NextResponse.json(await productStats(db));
    return NextResponse.json(await listPosts(db, query.get("productId") ?? ""));
  } catch (error) { return serverError(error); }
}

export async function POST(req: Request) {
  try {
    if (!allow(clientKey(req))) return NextResponse.json({ error: "Too many actions. Please wait a minute." }, { status: 429 });
    const parsed = Input.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return badRequest("Check the name, rating and text length.");
    const input = parsed.data;
    const asSeller = input.action === "hide" || (input.action === "post" && input.asSeller);
    if (asSeller) { const denied = requireOperator(req); if (denied) return denied; }
    const db = await getDb();
    if (input.action === "vote") await vote(db, input.postId, input.visitor, input.value);
    else if (input.action === "hide") await hidePost(db, input.postId);
    else {
      const author = !asSeller && /rezalee|seller/i.test(input.author) ? "Customer" : input.author;
      await addPost(db, { productId: input.productId, parentId: input.parentId, type: input.type, author, role: asSeller ? "seller" : "customer", rating: input.rating, body: input.body });
    }
    return NextResponse.json({ ok: true });
  } catch (error) { return serverError(error); }
}
