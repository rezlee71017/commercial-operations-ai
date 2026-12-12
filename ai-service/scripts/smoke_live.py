"""Manual Gemini/OpenRouter smoke test. Provider credentials are never printed."""
import asyncio
import time

import httpx

from app.main import build_router
from app.providers.router import ProviderRouter
from app.schemas import AssistantContext
from app.settings import get_settings
from app.tools import HttpCatalog
from app.agent import ShoppingAgent


async def main() -> None:
    settings = get_settings()
    async with httpx.AsyncClient() as client:
        configured = build_router(settings, client)
        catalog = HttpCatalog(settings.next_api_url, client, settings.tool_timeout_s)
        for name in ("gemini", "openrouter"):
            provider = next((item for item in configured.providers if item.name == name), None)
            if provider is None:
                print(f"provider={name} status=SKIPPED reason=not_configured")
                continue
            agent = ShoppingAgent(
                ProviderRouter([provider], max_retries=0),
                catalog,
                settings.agent_max_steps,
                settings.tool_timeout_s,
            )
            started = time.perf_counter()
            try:
                result = await agent.run(
                    "Find an in-stock charger under $100 and explain why it fits.",
                    context=AssistantContext(budget_cents=10_000),
                )
                latency_ms = round((time.perf_counter() - started) * 1000)
                print(f"provider={name} model={provider.model} status={result.status} latency_ms={latency_ms}")
                for trace in result.tool_trace:
                    print({
                        "tool": trace.tool,
                        "inputs": trace.inputs,
                        "result_summary": trace.result_summary,
                        "product_ids": trace.product_ids,
                        "ok": trace.ok,
                    })
                if result.status == "failed":
                    print("provider_result=FAILED (public error only; credentials omitted)")
            except Exception as error:  # noqa: BLE001 - manual smoke script reports safe exception type only
                latency_ms = round((time.perf_counter() - started) * 1000)
                print(f"provider={name} model={provider.model} status=ERROR error_type={type(error).__name__} latency_ms={latency_ms}")


if __name__ == "__main__":
    asyncio.run(main())
