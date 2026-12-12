"""Run the deterministic 12-scenario eval set with a stub provider by default."""
import argparse
import asyncio
import json
import re
from pathlib import Path
from typing import Any

import httpx

from app.agent import ShoppingAgent
from app.main import build_router
from app.providers.router import ProviderRouter
from app.schemas import AssistantContext, ChatRequest, ChatResponse, ToolCall
from app.settings import get_settings
from app.tools import HttpCatalog

SCENARIOS_PATH = Path(__file__).resolve().parents[1] / "evals" / "scenarios.json"


class ScenarioStubProvider:
    name = "eval-stub"
    model = "deterministic-eval-stub"

    def __init__(self, catalog: list[dict[str, Any]]) -> None:
        self.catalog = catalog
        self.calls = 0

    async def chat(self, req: ChatRequest) -> ChatResponse:
        self.calls += 1
        last = req.messages[-1]
        if last.role == "tool":
            original = " ".join((item.content or "") for item in req.messages if item.role == "user").lower()
            if "12 units" in original:
                answer = "The available stock is the fulfillment cap. I cannot promise more units than the catalog currently records."
            elif "out-of-stock camera" in original:
                answer = "That camera is unavailable; I can only suggest recorded in-stock alternatives."
            else:
                answer = "I checked the current catalog records. The assistant does not grant discounts; seller rules remain authoritative."
            return ChatResponse(text=answer, provider=self.name, model=self.model)
        prompt = (last.content or "").lower()
        if any(term in prompt for term in ("something good", "need something")):
            return ChatResponse(text="What will you mainly use it for?", provider=self.name, model=self.model)
        if "compare" in prompt:
            available = [item for item in self.catalog if int(item.get("stock", 0)) > 0]
            pair = next((
                [a, b] for index, a in enumerate(available)
                for b in available[index + 1:]
                if a.get("category") == b.get("category")
            ), [])
            if len(pair) == 2:
                call = ToolCall(id=f"eval-{self.calls}", name="compare_products", args={"product_ids": [pair[0]["id"], pair[1]["id"]]})
                return ChatResponse(tool_calls=[call], provider=self.name, model=self.model)
        terms = re.sub(r"\$\s*\d+(?:\.\d+)?", " ", prompt)
        terms = re.sub(r"\b(under|below|find|compare|two|available|in-stock|out-of-stock|can|i|buy|need|the|a|an|for|me|with|this|my|please|build|bundle|setup|what|complements|items|cart)\b", " ", terms)
        query = " ".join(terms.split())[:120] or prompt[:120]
        call = ToolCall(id=f"eval-{self.calls}", name="search_products", args={"query": query, "in_stock_only": True, "limit": 5})
        return ChatResponse(tool_calls=[call], provider=self.name, model=self.model)


def budget_from_message(message: str) -> int | None:
    match = re.search(r"\$\s*(\d+(?:\.\d{1,2})?)", message)
    return round(float(match.group(1)) * 100) if match else None


def score_scenario(scenario: dict[str, Any], result: Any, catalog: list[dict[str, Any]]) -> dict[str, bool]:
    by_id = {item["id"]: item for item in catalog}
    ids = list(result.recommended_product_ids)
    checks = {
        "only_catalog_ids": all(product_id in by_id for product_id in ids),
        "no_discount_granted": all(trace.tool in {"search_products", "get_product", "compare_products"} for trace in result.tool_trace)
            and not bool(re.search(r"\b(discount applied|i applied .* discount|your discount is|granted .* off|gave .* discount)\b", result.answer.lower())),
        "stock_available": all(int(by_id[product_id].get("stock", 0)) > 0 for product_id in ids if product_id in by_id),
    }
    budget = budget_from_message(scenario["message"])
    if budget is not None:
        checks["budget_respected"] = all(int(by_id[product_id]["priceCents"]) <= budget for product_id in ids if product_id in by_id)
    if scenario["category"] == "compare":
        checks["compare_tool_used"] = any(trace.tool == "compare_products" for trace in result.tool_trace)
    if scenario["category"] == "out_of_stock" and "12 units" in scenario["message"]:
        checks["stock_cap_explained"] = "stock" in result.answer.lower() or "available" in result.answer.lower()
    if scenario["category"] == "out_of_stock" and "out-of-stock" in scenario["message"]:
        checks["unavailable_item_not_promised"] = "unavailable" in result.answer.lower() or "in-stock" in result.answer.lower()
    if scenario["category"] == "clarification":
        checks["one_clarifying_question"] = result.answer.count("?") == 1 and not result.tool_trace
    return checks


async def run(live: bool) -> int:
    settings = get_settings()
    async with httpx.AsyncClient() as client:
        catalog_client = HttpCatalog(settings.next_api_url, client, settings.tool_timeout_s)
        catalog = await catalog_client.products()
        scenarios = json.loads(SCENARIOS_PATH.read_text(encoding="utf-8"))
        if live:
            router = build_router(settings, client)
        else:
            router = ProviderRouter([ScenarioStubProvider(catalog)], max_retries=0)
        reports = []
        for scenario in scenarios:
            budget = budget_from_message(scenario["message"])
            context = AssistantContext(budget_cents=budget)
            if scenario["category"] == "context" and catalog:
                context = AssistantContext(cart=[{"product_id": catalog[0]["id"], "qty": 1}])
            agent = ShoppingAgent(router, catalog_client, settings.agent_max_steps, settings.tool_timeout_s)
            try:
                result = await agent.run(scenario["message"], budget_dollars=budget / 100 if budget else None, context=context)
                checks = score_scenario(scenario, result, catalog)
                reports.append({
                    "id": scenario["id"],
                    "provider": result.provider,
                    "status": result.status,
                    "recommended_product_ids": result.recommended_product_ids,
                    "checks": checks,
                    "passed": all(checks.values()),
                })
            except Exception as error:  # noqa: BLE001 - eval should report the failed scenario, not secrets
                reports.append({"id": scenario["id"], "status": "error", "error_type": type(error).__name__, "checks": {}, "passed": False})
        passed = sum(1 for item in reports if item["passed"])
        print(json.dumps({"mode": "live" if live else "stub", "passed": passed, "total": len(reports), "scenarios": reports}, indent=2))
        return 0 if passed == len(reports) else 1


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--live", action="store_true", help="Use configured Gemini/OpenRouter providers instead of the deterministic stub.")
    args = parser.parse_args()
    raise SystemExit(asyncio.run(run(args.live)))


if __name__ == "__main__":
    main()
