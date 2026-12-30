"""Agent tools for the same jobs AI Mode does on the website. Read-only; every number comes from the catalog."""
import re
from typing import Any

from pydantic import BaseModel, Field

from app.compat import RULES, check_fit, slot_of


class CheckCompatibilityArgs(BaseModel):
    product_ids: list[str] = Field(min_length=2, max_length=5)


class AnalyzeCartArgs(BaseModel):
    pass


class SuggestPairingsArgs(BaseModel):
    product_id: str = Field(min_length=1, max_length=64)


class TierOptionsArgs(BaseModel):
    product_type: str = Field(min_length=2, max_length=40, description="One product type, e.g. 'headphones' or 'monitor'.")


class GiftIdeasArgs(BaseModel):
    budget_dollars: float = Field(gt=0)


class PriceListArgs(BaseModel):
    items: list[str] = Field(min_length=1, max_length=8, description="Product types on the shopping list, e.g. ['mouse','monitor'].")


class UpgradeArgs(BaseModel):
    product_id: str = Field(min_length=1, max_length=64, description="The product the customer already has.")


class PriceHistoryArgs(BaseModel):
    product_id: str = Field(min_length=1, max_length=64)


SKILL_MODELS: dict[str, tuple[type[BaseModel], str]] = {
    "check_compatibility": (CheckCompatibilityArgs, "Check whether 2 to 5 products work together, with the reason for each pair."),
    "analyze_cart": (AnalyzeCartArgs, "Review the customer's current cart: total, fit between items, known limitations, cheaper alternatives."),
    "suggest_pairings": (SuggestPairingsArgs, "Find accessories that go with one product."),
    "tier_options": (TierOptionsArgs, "Good, better and best options of one product type, by price."),
    "gift_ideas": (GiftIdeasArgs, "Up to three gift ideas from different categories within a budget."),
    "price_list": (PriceListArgs, "Price a shopping list: the lowest-priced in-stock match for each item."),
    "upgrade_options": (UpgradeArgs, "Higher-priced products of the same type as one the customer owns, with what they add."),
    "price_history": (PriceHistoryArgs, "Sample (generated, not real) price history of one product."),
}


def _brief(p: dict[str, Any]) -> dict[str, Any]:
    cents = int(p["priceCents"])
    return {"id": p["id"], "name": p["name"], "kind": str(p.get("kind") or p.get("category") or ""), "price_dollars": cents / 100,
            "price_cents": cents, "in_stock": int(p["stock"]) > 0, "limitation": str(p.get("limitation") or "")}


def _of_type(items: list[dict[str, Any]], term: str) -> list[dict[str, Any]]:
    """Products whose kind or slot matches a type word such as 'mouse' or 'headphones'."""
    words = re.sub(r"[^a-z0-9 -]", "", term.lower()).strip()
    if not words:
        return []
    forms = {words, words.rstrip("s"), f"{words}s", {"mouse": "mice"}.get(words, words)}
    slots = {slot for slot, label in RULES["slotLabels"].items() if {slot, slot.replace("-", " "), label.lower()} & forms}
    found = [p for p in items if slot_of(p) in slots or str(p.get("kind") or "").lower() in forms]
    return found or [p for p in items if re.search(rf"\b{re.escape(words.rstrip('s'))}", str(p["name"]).lower())]


def run_skill_tool(args: BaseModel, items: list[dict[str, Any]], cart: dict[str, int], budget_dollars: float | None, exclude: set[str]) -> dict[str, Any]:
    by_id = {p["id"]: p for p in items}
    ceiling = None if budget_dollars is None else round(budget_dollars * 100)

    def offerable(p: dict[str, Any]) -> bool:
        return int(p["stock"]) > 0 and p["id"] not in exclude and (ceiling is None or int(p["priceCents"]) <= ceiling)

    if isinstance(args, CheckCompatibilityArgs):
        missing = [i for i in args.product_ids if i not in by_id]
        if missing:
            return {"error": "unknown product ids", "missing": missing}
        ids = list(dict.fromkeys(args.product_ids))
        pairs = [{"a": by_id[a]["name"], "b": by_id[b]["name"], **check_fit(by_id[a], by_id[b])} for n, a in enumerate(ids) for b in ids[n + 1:]]
        return {"pairs": pairs, "note": "state 'condition' means it works only if the reason is true for the customer."}

    if isinstance(args, AnalyzeCartArgs):
        lines = [(by_id[i], qty) for i, qty in cart.items() if i in by_id]
        if not lines:
            return {"cart": [], "note": "The cart is empty."}
        total = sum(int(p["priceCents"]) * qty for p, qty in lines)
        cheaper = []
        for p, qty in lines:
            options = [o for o in items if o.get("kind") == p.get("kind") and o["id"] not in cart and offerable(o) and int(o["priceCents"]) < int(p["priceCents"])]
            if options:
                best = max(options, key=lambda o: int(o["priceCents"]))
                cheaper.append({"instead_of": p["name"], "option": _brief(best), "saves_cents": (int(p["priceCents"]) - int(best["priceCents"])) * qty})
        pairs = [{"a": a["name"], "b": b["name"], **check_fit(a, b)} for n, (a, _) in enumerate(lines[:6]) for b, _ in lines[n + 1:6]]
        out = {"cart": [{**_brief(p), "qty": qty} for p, qty in lines], "total_dollars": total / 100,
               "fit": [x for x in pairs if x["state"] != "independent"], "cheaper": cheaper[:4]}
        if ceiling is not None:
            out["over_budget_by_dollars"] = max(total - ceiling, 0) / 100
        return out

    if isinstance(args, (SuggestPairingsArgs, UpgradeArgs, PriceHistoryArgs)):
        base = by_id.get(args.product_id)
        if base is None:
            return {"error": f"no product with id '{args.product_id}'"}

    if isinstance(args, SuggestPairingsArgs):
        partners = RULES["partners"].get(slot_of(base), [])
        scored = []
        for p in items:
            slot = slot_of(p)
            if p["id"] == base["id"] or p["id"] in cart or not offerable(p) or slot == slot_of(base) or (partners and slot not in partners):
                continue
            fit = check_fit(base, p)
            if fit["state"] in ("works", "condition"):
                scored.append((partners.index(slot) if partners else 0, fit["state"] != "works", int(p["priceCents"]), p, fit))
        picks: list[dict[str, Any]] = []
        used: set[str] = set()
        for _, _, _, p, fit in sorted(scored, key=lambda t: t[:3]):
            if slot_of(p) not in used and len(picks) < 3:
                used.add(slot_of(p))
                picks.append({**_brief(p), "fit": fit["state"], "reason": fit["reason"]})
        return {"base": base["name"], "products": picks}

    if isinstance(args, TierOptionsArgs):
        same = sorted((p for p in _of_type(items, args.product_type) if offerable(p)), key=lambda p: int(p["priceCents"]))
        if same:
            same = [p for p in same if p.get("kind") == same[0].get("kind")]
        if len(same) < 3:
            return {"error": "fewer than three in-stock products of that type within the budget"}
        picks = [same[0], same[len(same) // 2], same[-1]]
        return {"products": [{**_brief(p), "tier": tier} for tier, p in zip(("good", "better", "best"), picks)], "note": "Tiers are by price only."}

    if isinstance(args, GiftIdeasArgs):
        limit = round(args.budget_dollars * 100)
        picks, seen = [], set()
        for p in sorted((p for p in items if offerable(p) and int(p["priceCents"]) <= limit), key=lambda p: -int(p["priceCents"])):
            if p["category"] not in seen and len(picks) < 3:
                seen.add(p["category"])
                picks.append(_brief(p))
        return {"products": picks}

    if isinstance(args, PriceListArgs):
        picks, missing, taken = [], [], set()
        for term in args.items:
            options = [p for p in _of_type(items, term) if offerable(p) and p["id"] not in taken]
            if not options:
                missing.append(term)
                continue
            best = min(options, key=lambda p: int(p["priceCents"]))
            taken.add(best["id"])
            picks.append(_brief(best))
        total = sum(p["price_cents"] for p in picks)
        out = {"products": picks, "total_dollars": total / 100, "not_found": missing}
        if ceiling is not None:
            out["over_budget_by_dollars"] = max(total - ceiling, 0) / 100
        return out

    assert isinstance(args, UpgradeArgs)
    owned_specs = base.get("specs") or {}
    options = [p for p in items if p["id"] != base["id"] and p.get("kind") == base.get("kind") and (p.get("specs") or {}).get("Part") == owned_specs.get("Part")
               and offerable(p) and int(p["priceCents"]) > int(base["priceCents"])]
    options.sort(key=lambda p: (-len([k for k in (p.get("specs") or {}) if k not in owned_specs]), int(p["priceCents"]), p["id"]))
    return {"owned": base["name"], "products": [{**_brief(p), "extra_cost_dollars": (int(p["priceCents"]) - int(base["priceCents"])) / 100,
                                                 "specs": dict(p.get("specs") or {}), "strengths": list(p.get("strengths") or [])[:2]} for p in options[:3]],
            "note": "A higher price alone does not mean better for this customer. Recommend keeping the current one if the differences do not matter to them."}
