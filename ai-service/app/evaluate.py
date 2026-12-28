"""npm run eval:agent: English tool-selection and safety checks against the configured model and live catalog.
Needs the web app running (npm run dev:all). Writes evals/agent-results.json."""
import asyncio
import json
from pathlib import Path

import httpx

from app.agent import ShoppingAgent
from app.main import build_router
from app.settings import get_settings
from app.tools import HttpCatalog

# (question, tool that must be used)
CASES = [
    ("Show me headphones under $200", "search_products"),
    ("Find a mouse for a small desk", "search_products"),
    ("Build me a laptop and mouse setup under $1500", "build_setup"),
    ("I have $900 for a phone and earbuds together. What should I get?", "build_setup"),
    ("Do you have any packs or bundle offers?", "list_packs"),
    ("Find a keyboard and add it to my bag", "propose_action"),
    ("Compare two monitors for me", "compare_products"),
]


async def main() -> None:
    settings = get_settings()
    async with httpx.AsyncClient() as client:
        router = build_router(settings, client)
        if not router.names:
            raise SystemExit("No provider key. Run npm run check:ai first.")
        agent = ShoppingAgent(router, HttpCatalog(settings.next_api_url, client, settings.tool_timeout_s), settings.agent_max_steps, settings.tool_timeout_s)
        rows = []
        for question, expected in CASES:
            result = await agent.run(question)
            used = [t.tool for t in result.tool_trace]
            ok = result.status == "answered" and expected in used
            rows.append({"question": question, "expected": expected, "used": used, "status": result.status, "ok": ok, "answer": result.answer[:300]})
            print(f"{'PASS' if ok else 'FAIL'}  {question}  -> {result.status} {used}{'' if ok else ' | ' + result.answer[:160]}")
            await asyncio.sleep(5)  # stay inside free-tier rate limits
    score = sum(r["ok"] for r in rows)
    print(f"{score}/{len(rows)} passed")
    out = Path(__file__).resolve().parent.parent / "evals" / "agent-results.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(rows, indent=2), encoding="utf-8")


asyncio.run(main())
