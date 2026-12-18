from fastapi.testclient import TestClient

from app.main import create_app
from app.nlu.model import parse
from app.providers.router import ProviderRouter
from app.settings import Settings
from scripts.eval_nlu import main as evaluate
from tests.conftest import CATALOG, FakeCatalog, ScriptedProvider, reply


def client(providers=()):
    settings = Settings(_env_file=None)
    return TestClient(create_app(settings, ProviderRouter(list(providers), max_retries=0), FakeCatalog()))


def run(c, message, **extra):
    return c.post("/v1/agent/run", json={"message": message, **extra}).json()


def test_slots_come_from_the_catalog():
    result = parse("show me Novaq laptop under $1,000", CATALOG)
    assert (result.intent, result.kind, result.brand, result.budget_dollars) == ("search", "Laptops", "Novaq", 1000.0)


def test_typos_are_tolerated():
    assert parse("find me a laptpos", CATALOG).intent == "search"


def test_intent_accuracy_does_not_regress():
    assert evaluate() >= 0.85


def test_search_is_answered_without_any_llm():
    with client() as c:
        body = run(c, "show me laptops under $1000")
    assert body["provider"] == "local-nlu"
    assert body["recommended_product_ids"] == ["p-laptop"]  # the other laptop is out of stock and over budget
    assert "$899.00" in body["answer"]


def test_session_budget_is_enforced():
    with client() as c:
        body = run(c, "show me laptops", context={"budget_cents": 50000})
    assert body["recommended_product_ids"] == []


def test_unknown_requirements_go_to_the_llm():
    provider = ScriptedProvider([reply("llm answer")], name="gemini")
    with client([provider]) as c:
        body = run(c, "show me a waterproof laptop for diving")
    assert body["answer"] == "llm answer"


def test_non_shopping_questions_are_not_answered_locally():
    provider = ScriptedProvider([reply("llm answer")], name="gemini")
    with client([provider]) as c:
        body = run(c, "what is your return policy")
    assert body["answer"] == "llm answer"


def test_without_llm_other_requests_return_503_so_the_web_app_can_fall_back():
    with client() as c:
        assert c.post("/v1/agent/run", json={"message": "compare these two"}).status_code == 503
        assert c.get("/health").json()["providers"] == ["local-nlu"]
