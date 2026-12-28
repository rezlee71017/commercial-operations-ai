from app.analytics import AnalyticsRequest, analyze
from app.tools import run_tool, tool_specs
from app.providers.gemini import build_payload
from app.schemas import ChatRequest
import json


def test_analyze_computes_from_rows():
    products = [{"id": "p1", "name": "Mouse", "category": "Mice", "stock": 2, "price_cents": 1000}]
    lines = [{"order_id": f"o{i}", "at": f"2026-{10 + i // 30:02d}-{i % 30 + 1:02d}T10:00:00Z", "product_id": "p1", "qty": 1, "revenue_cents": 1000} for i in range(60)]
    out = analyze(AnalyticsRequest(products=products, lines=lines))
    assert out["forecast"]["next_7_days_cents"] == 7000
    assert out["inventory"][0]["reorder_units"] > 0
    assert out["customers"]["simulated"] is True


def test_empty_orders():
    assert analyze(AnalyticsRequest(products=[], lines=[])) == {"empty": True}


class Catalog:
    async def products(self):
        row = lambda i, c, price, comp: {"id": i, "name": i, "category": c, "priceCents": price, "stock": 3, "compatibleWith": comp}
        return [row("l1", "Laptops", 50000, []), row("m1", "Mice", 2000, ["l1"]), row("m2", "Mice", 5000, [])]


async def test_build_setup_respects_budget_and_compatibility():
    out = await run_tool("build_setup", {"categories": ["Laptops", "Mice"], "budget_dollars": 600}, Catalog())
    assert [p["id"] for p in out["products"]] == ["l1", "m1"]
    assert "error" in await run_tool("build_setup", {"categories": ["Laptops", "Mice"], "budget_dollars": 100}, Catalog())


async def test_propose_action_never_executes_and_rejects_unknown_ids():
    ok = await run_tool("propose_action", {"action": "add_to_cart", "product_ids": ["m1"]}, Catalog())
    assert ok["proposed"]["names"] == ["m1"] and "Not executed" in ok["note"]
    assert "error" in await run_tool("propose_action", {"action": "add_to_cart", "product_ids": ["zz"]}, Catalog())


def test_gemini_schema_has_only_supported_keywords():
    declared = build_payload(ChatRequest(messages=[], tools=tool_specs()))["tools"][0]["functionDeclarations"]
    text = json.dumps(declared)
    assert "exclusiveMinimum" not in text and "additionalProperties" not in text and '"budget_dollars"' in text


async def test_build_setup_accepts_product_types():
    out = await run_tool("build_setup", {"categories": ["laptop", "l1"], "budget_dollars": 600}, Catalog())
    assert "error" in out
    ok = await run_tool("build_setup", {"categories": ["Laptops", "m1"], "budget_dollars": 600}, Catalog())
    assert [p["id"] for p in ok["products"]] == ["l1", "m1"]
