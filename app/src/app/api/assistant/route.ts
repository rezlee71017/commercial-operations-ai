import { NextResponse } from "next/server";
import { badRequest, serverError } from "@/api/http";
import { clientKey, createRateLimiter } from "@/api/rate-limit";
import { askAssistant, parseAssistantBody } from "@/core/assistant";
import { cardsFromCatalog, quoteBundle } from "@/core/assistant-cards";
import { getDb } from "@/db/client";
import { loadCatalog, loadRules } from "@/db/repo";

// 12 questions per minute per client: every question can cost several LLM calls on a free tier.
const allow = createRateLimiter(12, 60_000);

// POST /api/assistant accepts message, bounded conversation history, session ID and stated context.
// Cards are real catalog rows. Bundle discounts come only from a server quote of seller rules.
export async function POST(req: Request) {
  try {
    if (!allow(clientKey(req))) {
      return NextResponse.json({ error: "Too many questions. Please wait a minute.", code: "rate_limited" }, { status: 429 });
    }
    const parsed = parseAssistantBody(await req.json().catch(() => null));
    if (!parsed.ok) return badRequest(parsed.message);
    const result = await askAssistant(parsed.value, process.env, fetch, req.signal);
    if (!result.ok) return NextResponse.json({ error: result.message, code: result.code }, { status: result.httpStatus });
    let cards = result.cards ?? []
    let bundleQuote = null
    try {
      const db = await getDb()
      const [catalog, rules] = await Promise.all([loadCatalog(db), loadRules(db)])
      const fromCatalog = cardsFromCatalog(result.recommendedProductIds, catalog)
      if (fromCatalog.length) cards = fromCatalog
      bundleQuote = quoteBundle(cards, rules, parsed.value.context?.budgetCents)
    } catch {
      bundleQuote = null
    }
    return NextResponse.json({
      status: result.status,
      answer: result.answer,
      toolTrace: result.toolTrace,
      recommendedProductIds: result.recommendedProductIds,
      ...(result.answerPath ? { answerPath: result.answerPath } : {}),
      ...(result.sessionId ? { sessionId: result.sessionId } : {}),
      cards,
      actions: result.actions ?? [],
      ...(bundleQuote ? { bundleQuote } : {}),
    });
  } catch (e) {
    return serverError(e);
  }
}