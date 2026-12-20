"""Extra OpenAI-compatible providers (Groq, Cerebras, Mistral) and the provider cooldown. Offline: no network, no keys."""
import json

import httpx
import pytest

from app.errors import ProviderError
from app.main import build_router
from app.providers.openai_compat import OpenAICompatProvider
from app.providers.router import ProviderRouter
from app.schemas import ChatRequest, Message, ToolSpec
from app.settings import Settings
from tests.conftest import ScriptedProvider, reply

REQ = ChatRequest(messages=[Message(role="user", content="hi")])


def client_for(handler):
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


async def test_openai_compatible_request_shape_and_tool_call_parsing():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["auth"] = request.headers["authorization"]
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"model": "m1", "choices": [{"message": {"content": None, "tool_calls": [
            {"id": "c1", "type": "function", "function": {"name": "search_products", "arguments": "{\"query\": \"charger\"}"}}]}}]})

    provider = OpenAICompatProvider("groq", "KEY", "m1", client_for(handler), "https://api.groq.com/openai/v1/")
    tools = [ToolSpec(name="search_products", description="d", parameters={"type": "object", "properties": {}})]
    res = await provider.chat(ChatRequest(system="sys", messages=[Message(role="user", content="a charger")], tools=tools))
    assert seen["url"] == "https://api.groq.com/openai/v1/chat/completions"
    assert seen["auth"] == "Bearer KEY"
    assert "models" not in seen["body"] and seen["body"]["model"] == "m1"
    assert seen["body"]["messages"][0] == {"role": "system", "content": "sys"}
    assert res.provider == "groq" and res.tool_calls[0].name == "search_products" and res.tool_calls[0].args == {"query": "charger"}


@pytest.mark.parametrize("status,kind", [(429, "rate_limited"), (401, "auth"), (503, "unavailable"), (400, "bad_request")])
async def test_openai_compatible_error_mapping(status, kind):
    provider = OpenAICompatProvider("cerebras", "K", "m", client_for(lambda r: httpx.Response(status, text="nope")), "https://x.test/v1")
    with pytest.raises(ProviderError) as e:
        await provider.chat(REQ)
    assert e.value.kind == kind and e.value.provider == "cerebras"


async def test_build_router_follows_the_configured_order_and_skips_missing_keys():
    settings = Settings(_env_file=None, GEMINI_API_KEY="g", GROQ_API_KEY="q", MISTRAL_API_KEY="m", OPENROUTER_API_KEY="o",
                        LLM_PROVIDERS="groq,gemini,cerebras,mistral,openrouter")
    async with httpx.AsyncClient() as client:
        router = build_router(settings, client)
    assert router.names == ["groq", "gemini", "mistral", "openrouter"]  # cerebras has no key


def err(kind, provider="a"):
    return ProviderError(kind, provider, 429, "x")


async def test_a_failing_provider_is_skipped_during_cooldown_then_retried():
    now = [1000.0]
    a = ScriptedProvider([err("rate_limited"), reply("a back", provider="a")], name="a")
    b = ScriptedProvider([reply("b1", provider="b"), reply("b2", provider="b"), reply("b3", provider="b")], name="b")
    router = ProviderRouter([a, b], max_retries=0, cooldown_s=45, clock=lambda: now[0])

    assert (await router.chat(REQ)).provider == "b"
    assert router.cooling_down == ["a"]
    assert len(a.requests) == 1

    now[0] += 10  # still cooling down: a is not even tried
    assert (await router.chat(REQ)).provider == "b"
    assert len(a.requests) == 1

    now[0] += 60  # cooldown over: a is tried again and its success clears the state
    assert (await router.chat(REQ)).provider == "a"
    assert router.cooling_down == []


async def test_when_every_provider_is_cooling_down_they_are_all_tried_anyway():
    now = [0.0]
    a = ScriptedProvider([err("timeout"), reply("ok", provider="a")], name="a")
    router = ProviderRouter([a], max_retries=0, cooldown_s=45, clock=lambda: now[0])
    with pytest.raises(ProviderError):
        await router.chat(REQ)
    assert router.cooling_down == ["a"]
    assert (await router.chat(REQ)).provider == "a"  # nothing else to try, so it is tried despite the cooldown


async def test_forcing_a_provider_ignores_its_cooldown():
    now = [0.0]
    a = ScriptedProvider([err("unavailable"), reply("ok", provider="a")], name="a")
    b = ScriptedProvider([reply("b", provider="b")], name="b")
    router = ProviderRouter([a, b], max_retries=0, cooldown_s=45, clock=lambda: now[0])
    await router.chat(REQ)
    forced = ChatRequest(messages=REQ.messages, provider="a")
    assert (await router.chat(forced)).provider == "a"
