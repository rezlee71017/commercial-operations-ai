from app.schemas import SessionMemory
from app.sessions import SessionStore


def test_session_store_expires_idle_sessions_by_ttl():
    now = [100.0]
    store = SessionStore(ttl_seconds=10, max_sessions=5, clock=lambda: now[0])
    store.get_or_create("one")
    now[0] = 109.0
    assert store.get("one") is not None
    now[0] = 120.0
    assert store.get("one") is None


def test_session_store_evicts_least_recently_used_at_capacity():
    now = [0.0]
    store = SessionStore(ttl_seconds=100, max_sessions=2, clock=lambda: now[0])
    store.get_or_create("one")
    now[0] += 1
    store.get_or_create("two")
    now[0] += 1
    assert store.get("one") is not None  # make one most-recently-used
    store.get_or_create("three")
    assert store.get("two") is None
    assert store.get("one") is not None
    assert store.get("three") is not None


def test_session_memory_updates_refresh_idle_ttl():
    now = [0.0]
    store = SessionStore(ttl_seconds=5, max_sessions=2, clock=lambda: now[0])
    store.get_or_create("one")
    now[0] = 4
    store.set_memory("one", SessionMemory(budget_cents=5000))
    now[0] = 8
    assert store.get("one").memory.budget_cents == 5000
