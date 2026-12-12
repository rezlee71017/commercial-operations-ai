from types import SimpleNamespace
import json
from pathlib import Path

from scripts.eval_runner import budget_from_message, score_scenario


def test_budget_parser_uses_integer_minor_units():
    assert budget_from_message("Find headphones under $99.50") == 9950
    assert budget_from_message("Compare phones") is None


def test_eval_scores_catalog_budget_stock_and_discount_constraints():
    catalog = [
        {"id": "p-a", "priceCents": 5000, "stock": 2},
        {"id": "p-b", "priceCents": 12000, "stock": 0},
    ]
    result = SimpleNamespace(
        recommended_product_ids=["p-a"],
        tool_trace=[SimpleNamespace(tool="search_products", inputs={"query": "headphones"}, result_summary="one item", product_ids=["p-a"], ok=True)],
        answer="I checked the catalog. No discount was applied.",
    )
    checks = score_scenario({"message": "Find headphones under $100", "category": "budget"}, result, catalog)
    assert all(checks.values())


def test_eval_fails_when_a_recommended_id_is_unknown_or_out_of_stock():
    catalog = [{"id": "p-a", "priceCents": 5000, "stock": 0}]
    result = SimpleNamespace(recommended_product_ids=["unknown", "p-a"], tool_trace=[], answer="Here you go.")
    checks = score_scenario({"message": "Find something", "category": "budget"}, result, catalog)
    assert checks["only_catalog_ids"] is False
    assert checks["stock_available"] is False


def test_eval_suite_contains_twelve_named_scenarios():
    scenarios = json.loads((Path(__file__).resolve().parents[1] / "evals" / "scenarios.json").read_text())
    assert len(scenarios) == 12
    assert len({scenario["id"] for scenario in scenarios}) == 12
