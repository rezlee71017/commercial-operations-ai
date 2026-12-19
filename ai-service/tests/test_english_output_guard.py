from app.agent import ShoppingAgent, _ENGLISH_FALLBACK
from app.providers.router import ProviderRouter
from tests.conftest import FakeCatalog, ScriptedProvider, reply


def _make_agent(script):
    prov = ScriptedProvider(script)
    return ShoppingAgent(ProviderRouter([prov], max_retries=0), FakeCatalog()), prov


async def test_persian_input_receives_english_reply():
    agent, prov = _make_agent([reply("Here are matching items from our catalog in English.")])
    res = await agent.run("یه شارژر ارزون می‌خوام")
    assert res.status == "answered"
    assert "English only" in prov.requests[0].system
    assert res.answer == "Here are matching items from our catalog in English."


async def test_persian_output_retries_once_then_uses_english_reply():
    agent, prov = _make_agent([
        reply("این یک پاسخ فارسی است."),
        reply("The USB-C Charger 65W is $39.00."),
    ])
    res = await agent.run("charger")
    assert res.status == "answered"
    assert res.answer == "The USB-C Charger 65W is $39.00."
    assert len(prov.requests) == 2


async def test_persian_output_twice_falls_back_to_deterministic_english():
    agent, _ = _make_agent([
        reply("پاسخ اول فارسی"),
        reply("پاسخ دوم هنوز فارسی"),
    ])
    res = await agent.run("charger")
    assert res.status == "answered"
    assert res.answer == _ENGLISH_FALLBACK


async def test_normal_english_reply_is_unaffected():
    agent, prov = _make_agent([reply("The USB-C Charger 65W is $39.00.")])
    res = await agent.run("Show me a charger")
    assert res.status == "answered"
    assert res.answer == "The USB-C Charger 65W is $39.00."
    assert len(prov.requests) == 1
