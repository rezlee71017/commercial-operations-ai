"""Shopping-agent tools. They read the PUBLIC catalog only (no cost or margin) and every number the
model sees comes from here, never from the model itself. Arguments are validated with Pydantic."""
import itertools
import json
import re
from typing import Any, Literal, Protocol

import httpx
from pydantic import BaseModel, Field, ValidationError

from app.schemas import ToolSpec
from app.skills import SKILL_MODELS, PriceHistoryArgs, run_skill_tool


class CatalogClient(Protocol):
    async def products(self) -> list[dict[str, Any]]: ...


class HttpCatalog:
    """Reads GET /api/products from the Next.js app (public projection: no cost, no margin)."""

    def __init__(self, base_url: str, client: httpx.AsyncClient, timeout_s: float = 10.0):
        self.base_url, self.client, self.timeout_s = base_url.rstrip("/"), client, timeout_s

    async def products(self) -> list[dict[str, Any]]:
        res = await self.client.get(f"{self.base_url}/api/products", timeout=self.timeout_s)
        res.raise_for_status()
        return list(res.json().get("products", []))

    async def offers(self) -> list[dict[str, Any]]:
        res = await self.client.get(f"{self.base_url}/api/offers", timeout=self.timeout_s)
        res.raise_for_status()
        data = res.json()
        return list(data if isinstance(data, list) else data.get("offers", []))

    async def price_history(self, product_id: str) -> dict[str, Any]:
        res = await self.client.get(f"{self.base_url}/api/price-history", params={"id": product_id}, timeout=self.timeout_s)
        res.raise_for_status()
        return dict(res.json())


class SearchProductsArgs(BaseModel):
    query: str = Field(min_length=1, max_length=120, description="Words describing the product, e.g. 'usb-c charger' or 'laptop'.")
    category: str | None = Field(default=None, description="Optional exact category name.")
    max_price_dollars: float | None = Field(default=None, gt=0, description="Optional price ceiling in dollars.")
    in_stock_only: bool = Field(default=True, description="Only return products that are in stock.")
    limit: int = Field(default=5, ge=1, le=10)


class ListPacksArgs(BaseModel):
    pass


class GetProductArgs(BaseModel):
    product_id: str = Field(min_length=1, max_length=64)


class CompareProductsArgs(BaseModel):
    product_ids: list[str] = Field(min_length=2, max_length=4)


class BuildSetupArgs(BaseModel):
    categories: list[str] = Field(min_length=2, max_length=4, description="Category names or product types (e.g. 'phone', 'earbuds'); one product is picked for each.")
    budget_dollars: float = Field(gt=0, description="Total budget for the whole setup.")


def _best_setup(items: list[dict[str, Any]], categories: list[str], budget_cents: int, exclude: set[str]) -> dict[str, Any]:
    """Exhaustive search over an even price spread per category: most stated compatibility, then best use of budget."""
    pools = []
    for name in categories:
        term = name.lower().strip()
        usable = [p for p in items if int(p["stock"]) > 0 and p["id"] not in exclude]
        single = term[:-1] if term.endswith("s") else term
        matches = [p for p in usable if p["category"].lower() == term] or [p for p in usable if re.search(rf"\b{re.escape(single)}", f"{p.get('kind') or ''} {p['name']}".lower())]
        pool = sorted(matches, key=lambda p: int(p["priceCents"]))
        if not pool:
            return {"error": f"nothing in stock for category '{name}'", "categories": sorted({p["category"] for p in items})}
        step = max(len(pool) // 14, 1)
        pools.append(list({p["id"]: p for p in [*pool[::step], pool[-1]]}.values()))
    best = None
    for combo in itertools.product(*pools):
        total = sum(int(p["priceCents"]) for p in combo)
        if total > budget_cents or len({p["id"] for p in combo}) < len(combo):
            continue
        links = sum(1 for a, b in itertools.combinations(combo, 2) if b["id"] in (a.get("compatibleWith") or []) or a["id"] in (b.get("compatibleWith") or []))
        score = (links, total)
        if best is None or score > best[0]:
            best = (score, combo, total)
    if best is None:
        return {"error": "no combination fits the budget", "cheapest_total_dollars": sum(int(p[0]["priceCents"]) for p in pools) / 100}
    return {"products": [_view(p) for p in best[1]], "total_dollars": best[2] / 100, "stated_compatible_pairs": best[0][0],
            "note": "Compatibility counts only links stated in the catalog; other pairs are unconfirmed."}


class ProposeActionArgs(BaseModel):
    action: Literal["add_to_cart", "compare"]
    product_ids: list[str] = Field(min_length=1, max_length=4, description="Ids returned by other tools.")


TOOL_MODELS: dict[str, tuple[type[BaseModel], str]] = {
    "build_setup": (BuildSetupArgs, "Pick one product per category for a complete setup within a total budget."),
    "propose_action": (ProposeActionArgs, "Offer a button to add products to the cart or compare them. Nothing happens until the customer presses it."),
    "list_packs": (ListPacksArgs, "List store-approved discount packs with their products and discount percent."),
    "search_products": (SearchProductsArgs, "Search the store catalog. Returns real prices and stock; use it before recommending anything."),
    "get_product": (GetProductArgs, "Get one product by id (price, stock, category, compatible products)."),
    "compare_products": (CompareProductsArgs, "Compare 2 to 4 products side by side by id, with price difference and stated compatibility."),
    **SKILL_MODELS,
}


def _strip_titles(node: Any) -> Any:
    if isinstance(node, dict):
        return {k: _strip_titles(v) for k, v in node.items() if k != "title"}
    if isinstance(node, list):
        return [_strip_titles(x) for x in node]
    return node


def tool_specs() -> list[ToolSpec]:
    return [ToolSpec(name=n, description=d, parameters=_strip_titles(m.model_json_schema())) for n, (m, d) in TOOL_MODELS.items()]


def _view(p: dict[str, Any]) -> dict[str, Any]:
    cents = int(p["priceCents"])
    return {
        "id": p["id"],
        "name": p["name"],
        "brand": str(p.get("brand") or ""),
        "kind": str(p.get("kind") or p.get("category") or ""),
        "category": p["category"],
        "specs": dict(p.get("specs") or {}) if isinstance(p.get("specs") or {}, dict) else {},
        "strengths": list(p.get("strengths") or []),
        "limitation": str(p.get("limitation") or ""),
        "price_dollars": round(cents / 100, 2),  # display only; money is integer cents in the backend
        "price_cents": cents,
        "stock": int(p["stock"]),
        "in_stock": int(p["stock"]) > 0,
        "compatible_with": list(p.get("compatibleWith") or []),
    }


async def run_tool(name: str, raw_args: dict[str, Any], catalog: CatalogClient, budget_dollars: float | None = None, exclude: set[str] | None = None, cart: dict[str, int] | None = None) -> dict[str, Any]:
    """Never raises for bad model input: the model gets an error object and may retry."""
    if name not in TOOL_MODELS:
        return {"error": f"unknown tool '{name}'", "available_tools": sorted(TOOL_MODELS)}
    try:
        args = TOOL_MODELS[name][0].model_validate(raw_args)
    except ValidationError as e:
        return {"error": "invalid arguments", "details": [f"{'.'.join(map(str, x['loc']))}: {x['msg']}" for x in e.errors()][:5]}

    if isinstance(args, PriceHistoryArgs):
        history = await catalog.price_history(args.product_id)  # generated by the web app, one source of truth
        return {"product_id": args.product_id, "is_sample_data": True, "low_dollars": history["lowCents"] / 100, "high_dollars": history["highCents"] / 100,
                "today_dollars": history["points"][-1]["priceCents"] / 100,
                "note": "Generated sample history, not real past prices. Say so, and never advise buying or waiting because of it."}

    if name == "list_packs":
        return {"packs": await catalog.offers()}

    items = await catalog.products()
    by_id = {p["id"]: p for p in items}

    if name in SKILL_MODELS:
        return run_skill_tool(args, items, cart or {}, budget_dollars, exclude or set())

    if isinstance(args, ProposeActionArgs):
        bad = [i for i in args.product_ids if i not in by_id or (args.action == "add_to_cart" and int(by_id[i]["stock"]) <= 0)]
        if bad or (args.action == "compare" and len(args.product_ids) < 2):
            return {"error": "unknown or out-of-stock products, or fewer than two to compare", "rejected": bad}
        return {"proposed": {"type": args.action, "product_ids": args.product_ids, "names": [by_id[i]["name"] for i in args.product_ids]},
                "note": "Not executed. The customer must press the button."}

    if isinstance(args, BuildSetupArgs):
        limit = min(args.budget_dollars, budget_dollars) if budget_dollars is not None else args.budget_dollars
        return _best_setup(items, args.categories, round(limit * 100), exclude or set())

    if isinstance(args, SearchProductsArgs):
        ceiling = args.max_price_dollars
        if budget_dollars is not None:  # the customer's budget is enforced here, not by the model
            ceiling = min(ceiling, budget_dollars) if ceiling is not None else budget_dollars
        words = re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*", args.query.casefold())
        aliases = {"headphone": "headphones", "earbud": "earbuds", "mouse": "mice", "laptop": "laptops", "phone": "phones", "tablet": "tablets", "keyboard": "keyboards", "charger": "chargers", "monitor": "monitors"}
        expanded_words = list(dict.fromkeys(words + [aliases[word] for word in words if word in aliases]))
        scored = []
        for p in items:
            specs = p.get("specs") if isinstance(p.get("specs"), dict) else {}
            searchable = [p.get("name", ""), p.get("brand", ""), p.get("kind", ""), p.get("category", ""), *[f"{key} {value}" for key, value in specs.items()], *(p.get("strengths") or [])]
            hay = " ".join(str(value) for value in searchable).casefold()
            score = sum(1 for word in expanded_words if word in hay)
            if score == 0:
                continue
            if args.category and p["category"].lower() != args.category.lower():
                continue
            if args.in_stock_only and int(p["stock"]) <= 0:
                continue
            if ceiling is not None and int(p["priceCents"]) > round(ceiling * 100):
                continue
            scored.append((-score, int(p["priceCents"]), p))
        scored.sort(key=lambda t: (t[0], t[1]))
        found = [_view(p) for _, _, p in scored[: args.limit]]
        out: dict[str, Any] = {"count": len(found), "products": found}
        if budget_dollars is not None:
            out["budget_dollars_enforced"] = budget_dollars
        return out

    if isinstance(args, GetProductArgs):
        p = by_id.get(args.product_id)
        return _view(p) if p else {"error": f"no product with id '{args.product_id}'"}

    assert isinstance(args, CompareProductsArgs)
    missing = [i for i in args.product_ids if i not in by_id]
    if missing:
        return {"error": "unknown product ids", "missing": missing}
    views = [_view(by_id[i]) for i in args.product_ids]
    cheapest = min(views, key=lambda v: v["price_cents"])
    pairs = []
    for a in views:
        for b in views:
            if a["id"] < b["id"]:
                known = b["id"] in a["compatible_with"] or a["id"] in b["compatible_with"]
                pairs.append({"a": a["id"], "b": b["id"], "listed_as_compatible": known})
    return {
        "products": views,
        "cheapest_id": cheapest["id"],
        "price_difference_cents": max(v["price_cents"] for v in views) - cheapest["price_cents"],
        "compatibility": pairs,
        "note": "listed_as_compatible=false means the catalog does not state compatibility; it does not prove incompatibility.",
    }


def tool_result_text(result: dict[str, Any]) -> str:
    return json.dumps(result, ensure_ascii=False)[:6000]
