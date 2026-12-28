"""npm run check:ai: asks every configured provider for a real tool call and prints why it fails. Never prints keys."""
import asyncio

import httpx

from app.errors import ProviderError
from app.main import build_router
from app.schemas import ChatRequest, Message
from app.settings import get_settings
from app.tools import tool_specs


async def models_hint(provider, client: httpx.AsyncClient) -> str:
    if not hasattr(provider, "base_url"):
        return ""
    gemini = provider.name == "gemini"
    headers = {"x-goog-api-key": provider.api_key} if gemini else {"Authorization": f"Bearer {provider.api_key}"}
    try:
        data = (await client.get(f"{provider.base_url}/models", headers=headers, timeout=20)).json()
        names = [m.get("name", "").removeprefix("models/") if gemini else m.get("id", "") for m in data.get("models" if gemini else "data", [])]
        return ", ".join(n for n in names if n)[:600]
    except Exception:
        return ""


async def main() -> None:
    async with httpx.AsyncClient() as client:
        providers = build_router(get_settings(), client).providers
        if not providers:
            print("No provider has a key. Put GEMINI_API_KEY=... (or GROQ_API_KEY=...) in ai-service/.env")
        working = 0
        for p in providers:
            try:
                res = await p.chat(ChatRequest(system="Use the tools.", messages=[Message(role="user", content="Search for headphones.")], tools=tool_specs()))
                working += 1
                print(f"OK    {p.name} ({p.model}) {'called ' + res.tool_calls[0].name if res.tool_calls else 'answered without calling a tool'}")
            except ProviderError as e:
                print(f"FAIL  {p.name} ({p.model}) {e}")
                if hint := await models_hint(p, client):
                    print(f"      models this key can see: {hint}")
        print(f"{working} of {len(providers)} providers working")


asyncio.run(main())
