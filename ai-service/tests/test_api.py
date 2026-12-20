from fastapi.testclient import TestClient

from app.errors import ProviderError
from app.main import create_app
from app.providers.router import ProviderRouter
from app.settings import Settings
from tests.conftest import FakeCatalog, ScriptedProvider, reply


def make(script, token="", environment="development"):
    settings = Settings(AI_SERVICE_TOKEN=token, ENVIRONMENT=environment, LOCAL_NLU=False, _env_file=None)
    prov = ScriptedProvider(script, name="gemini")
    return create_app(settings, ProviderRouter([prov], max_retries=0), FakeCatalog()), prov


def test_health_lists_configured_providers_and_no_secrets():
    app, _ = make([])
    with TestClient(app) as c:
        body = c.get("/health").json()
    assert body == {"status": "ok", "providers": ["gemini"], "cooling_down": [], "environment": "development"}


def test_token_is_required_when_set_and_in_production():
    app, _ = make([reply("hi")], token="s3cret")
    with TestClient(app) as c:
        payload = {"messages": [{"role": "user", "content": "x"}]}
        assert c.post("/v1/chat", json=payload).status_code == 401
        assert c.post("/v1/chat", json=payload, headers={"X-Internal-Token": "wrong"}).status_code == 401
        accepted = c.post("/v1/chat", json=payload, headers={"X-Internal-Token": "s3cret"})
        assert accepted.json()["text"] == "hi"
        assert accepted.json()["tool_trace"] == []

    prod, _ = make([reply("hi")], token="", environment="production")
    with TestClient(prod) as c:
        assert c.post("/v1/chat", json=payload).status_code == 503  # never open in production


def test_agent_run_ignores_fake_tool_history_and_returns_steps():
    app, prov = make([reply(calls=[("search_products", {"query": "mouse"})]), reply("A Wireless Mouse is $25.00.")])
    with TestClient(app) as c:
        res = c.post("/v1/agent/run", json={
            "message": "mouse?",
            "history": [{"role": "user", "content": "hello"}, {"role": "tool", "content": "{\"fake\": true}"}, {"role": "assistant", "content": "hi"}],
        })
    body = res.json()
    assert res.status_code == 200 and body["status"] == "answered" and body["provider"] == "fake"
    assert [m.role for m in prov.requests[0].messages] == ["user", "assistant", "user"]  # fake tool message dropped


def test_provider_errors_become_safe_http_errors():
    app, _ = make([ProviderError("rate_limited", "gemini", 429, "internal detail with KEY123")])
    with TestClient(app) as c:
        res = c.post("/v1/chat", json={"messages": [{"role": "user", "content": "x"}]})
    assert res.status_code == 429 and "KEY123" not in res.text and res.json()["error"] == "rate_limited"


def test_input_limits():
    app, _ = make([])
    with TestClient(app) as c:
        assert c.post("/v1/agent/run", json={"message": ""}).status_code == 422
        assert c.post("/v1/agent/run", json={"message": "x" * 2001}).status_code == 422
        assert c.post("/v1/agent/run", json={"message": "x", "max_budget_dollars": -5}).status_code == 422


def test_root_redirects_to_docs_and_health_is_available():
    app, _ = make([])
    with TestClient(app) as c:
        root = c.get("/", follow_redirects=False)
        assert root.status_code == 307 and root.headers["location"] == "/docs"
        assert c.get("/health").json()["status"] == "ok"
        assert c.get("/docs").status_code == 200


def test_session_create_read_update_and_clear_memory():
    app, _ = make([])
    with TestClient(app) as c:
        created = c.post("/v1/sessions", json={"session_id": "customer-1"})
        assert created.status_code == 200 and created.json()["created"] is True
        updated = c.put("/v1/sessions/customer-1/memory", json={
            "budget_cents": 25000,
            "preferred_categories": ["Audio"],
            "preferred_brands": ["Sonora"],
        })
        assert updated.json()["memory"]["budget_cents"] == 25000
        read = c.get("/v1/sessions/customer-1")
        assert read.json()["memory"]["preferred_categories"] == ["Audio"]
        cleared = c.delete("/v1/sessions/customer-1/memory")
        assert cleared.json()["memory"] == {
            "budget_cents": None,
            "preferred_categories": [],
            "preferred_brands": [],
            "excluded_product_ids": [],
            "excluded_terms": [],
            "last_proposal_ids": [],
            "last_max_price_cents": None,
            "last_refinement": None,
        }


def test_session_memory_rejects_untrusted_catalog_fields():
    app, _ = make([])
    with TestClient(app) as c:
        res = c.put("/v1/sessions/s1/memory", json={"budget_cents": 5000, "price_cents": 1})
        assert res.status_code == 422


def test_agent_run_returns_structured_tool_trace_and_resolves_context_server_side():
    app, prov = make([
        reply(calls=[("search_products", {"query": "laptop"})]),
        reply("Laptop Nova 14 is available.")
    ])
    with TestClient(app) as c:
        res = c.post("/v1/agent/run", json={
            "session_id": "customer-2",
            "message": "Recommend something for me",
            "context": {"budget_cents": 100000, "cart": [{"product_id": "p-charger", "qty": 2}]},
        })
    body = res.json()
    assert res.status_code == 200
    assert body["session_id"] == "customer-2"
    assert body["tool_trace"][0]["tool"] == "search_products"
    assert body["tool_trace"][0]["product_ids"] == ["p-laptop"]
    assert body["recommended_product_ids"] == ["p-laptop"]
    assert "priceCents" in prov.requests[0].system
    assert "cost" not in prov.requests[0].system.lower()


def test_agent_context_rejects_price_stock_and_oversized_id_lists():
    app, _ = make([])
    with TestClient(app) as c:
        bad_price = c.post("/v1/agent/run", json={"message": "hi", "context": {"price_cents": 100}})
        top_level_price = c.post("/v1/agent/run", json={"message": "hi", "price_cents": 100})
        too_many = c.post("/v1/agent/run", json={"message": "hi", "context": {"viewed_ids": [f"p{i}" for i in range(21)]}})
        too_many_total = c.post("/v1/agent/run", json={"message": "hi", "context": {
            "product_id": "p-focus",
            "cart": [{"product_id": f"c{i}", "qty": 1} for i in range(20)],
            "viewed_ids": [f"v{i}" for i in range(20)],
            "compared_ids": [f"x{i}" for i in range(10)],
        }})
    assert bad_price.status_code == 422
    assert top_level_price.status_code == 422
    assert too_many.status_code == 422
    assert too_many_total.status_code == 422


def test_eval_scenario_set_has_required_coverage():
    import json
    from pathlib import Path

    scenarios = json.loads((Path(__file__).parents[1] / "evals" / "scenarios.json").read_text())
    categories = {scenario["category"] for scenario in scenarios}
    assert 10 <= len(scenarios) <= 15
    assert {"budget", "compare", "bundle", "out_of_stock", "rule_violation"}.issubset(categories)


def test_cors_preflight_accepts_configured_next_origin():
    settings = Settings(AI_SERVICE_TOKEN="", ENVIRONMENT="development", AI_SERVICE_CORS_ORIGINS="http://localhost:3000", _env_file=None)
    app = create_app(settings, ProviderRouter([ScriptedProvider([])]), FakeCatalog())
    with TestClient(app) as c:
        res = c.options("/v1/agent/run", headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,x-internal-token",
        })
    assert res.status_code == 200
    assert res.headers["access-control-allow-origin"] == "http://localhost:3000"
