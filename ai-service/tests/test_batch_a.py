from fastapi.testclient import TestClient

from app.context_policy import apply_session_refinement, classify_refinement, filter_tool_result
from app.errors import ProviderError
from app.main import create_app
from app.providers.router import ProviderRouter
from app.settings import Settings
from tests.conftest import FakeCatalog, ScriptedProvider, reply


def test_refinement_kinds_feed_the_recursive_exclusion_filter():
    assert classify_refinement("show something cheaper") == "cheaper"
    assert classify_refinement("something bigger please") == "bigger"
    assert classify_refinement("something else") == "else"
    assert classify_refinement("a laptop without charger") == "without"
    assert classify_refinement("which one is cheaper, A or B") is None
    shown, rejected, budget, terms, kind = apply_session_refinement(
        "show something cheaper", None, [], [], None, ["p-laptop"], 89900, [],
    )
    assert kind == "cheaper" and shown == ["p-laptop"] and budget == 89899 and terms == []
    filtered = filter_tool_result(
        {"products": [{"id": "p-laptop", "name": "Laptop Nova 14"}, {"id": "p-mouse", "name": "Wireless Mouse"}]},
        set(),
        set(shown),
    )
    assert [item["id"] for item in filtered["products"]] == ["p-mouse"]
    _, _, _, terms, kind = apply_session_refinement("a mouse without cable", None, [], [], None, [], None, [])
    assert kind == "without" and terms == ["cable"]


def test_status_reports_which_path_answered_and_cards_use_catalog_prices():
    settings = Settings(AI_SERVICE_TOKEN="", ENVIRONMENT="development", LOCAL_NLU=False, _env_file=None)
    prov = ScriptedProvider([
        reply(calls=[("search_products", {"query": "mouse"})]),
        reply("Wireless Mouse is $25.00."),
    ], name="gemini")
    app = create_app(settings, ProviderRouter([prov], max_retries=0), FakeCatalog())
    with TestClient(app) as client:
        before = client.get("/v1/status").json()
        assert before["last_answer_path"] is None and before["llm_providers"] == ["gemini"] and before["deterministic_fallback"] is True
        res = client.post("/v1/agent/run", json={"session_id": "s-cards", "message": "mouse?"})
        body = res.json()
        assert body["answer_path"] == "llm"
        assert body["cards"] == [{"id": "p-mouse", "name": "Wireless Mouse", "price_cents": 2500, "stock": 12, "in_stock": True}]
        assert client.get("/v1/status").json()["last_answer_path"] == "llm"
        memory = client.get("/v1/sessions/s-cards").json()["memory"]
        assert memory["last_proposal_ids"] == ["p-mouse"]
        assert memory["last_max_price_cents"] == 2500


async def test_timeout_is_retried_once_then_falls_back():
    slept = []

    async def sleep(seconds):
        slept.append(seconds)

    a = ScriptedProvider([ProviderError("timeout", "a", None, "slow"), reply("ok", provider="a")], name="a")
    res = await ProviderRouter([a], max_retries=1, sleep=sleep).chat(
        __import__("app.schemas", fromlist=["ChatRequest"]).ChatRequest(messages=[__import__("app.schemas", fromlist=["Message"]).Message(role="user", content="hi")])
    )
    assert res.text == "ok" and slept == [0]
