"""Answers the requests our own model understands well, using the same catalog tools as the LLM agent."""
from app.nlu.model import parse
from app.schemas import AgentRunResponse, AgentStep, ProductCard, ToolTrace
from app.tools import CatalogClient, run_tool

MIN_CONFIDENCE = 0.6


async def answer_locally(
    message: str,
    catalog: CatalogClient,
    budget_dollars: float | None,
    session_id: str | None,
    llm_available: bool,
) -> AgentRunResponse | None:
    """Return None when the request should go to the LLM agent."""
    try:
        products = await catalog.products()
    except Exception:  # let the normal agent path report catalog problems
        return None
    parsed = parse(message, products)
    if parsed.intent != "search" or parsed.confidence < MIN_CONFIDENCE or not parsed.kind:
        return None
    if parsed.unexplained and llm_available:
        return None

    limits = [value for value in (parsed.budget_dollars, budget_dollars) if value]
    ceiling = min(limits) if limits else None
    args = {"query": " ".join(filter(None, [parsed.brand, parsed.kind])), "limit": 10}
    result = await run_tool("search_products", args, catalog, ceiling)
    found = [
        p for p in result.get("products", [])
        if p["kind"].lower() == parsed.kind.lower() and (not parsed.brand or p["brand"].lower() == parsed.brand.lower())
    ][:3]

    label = " ".join(filter(None, [parsed.brand, parsed.kind.lower()]))
    under = f" under ${ceiling:,.0f}" if ceiling else ""
    if found:
        lines = [f"- {p['name']} ({p['brand']}): ${p['price_dollars']:,.2f}, {p['stock']} in stock" for p in found]
        answer = f"Here are {len(found)} {label} option(s){under}:\n" + "\n".join(lines)
    else:
        answer = f"I found no {label} in stock{under}. You could raise the budget or try another brand."
    if parsed.unexplained:
        answer += f"\n\nI could not check these words against the catalog: {', '.join(parsed.unexplained)}."

    ids = [p["id"] for p in found]
    cards = [
        ProductCard(id=p["id"], name=p["name"], price_cents=int(p["price_cents"]), stock=int(p["stock"]), in_stock=bool(p["in_stock"]))
        for p in found
    ]
    return AgentRunResponse(
        status="answered",
        answer=answer,
        provider="local-nlu",
        session_id=session_id,
        recommended_product_ids=ids,
        answer_path="deterministic",
        cards=cards,
        steps=[AgentStep(kind="model", detail=f"local-nlu: {parsed.intent} {parsed.confidence:.0%}")],
        tool_trace=[ToolTrace(tool="search_products", inputs=args, result_summary=f"Returned {len(ids)} catalog product(s).", product_ids=ids)],
    )
