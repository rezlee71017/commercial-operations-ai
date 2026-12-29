import pytest

from app.nlu.model import parse


@pytest.mark.parametrize("text, dollars", [
    ("headphones under $1,200", 1200),
    ("laptop budget 1.5k", 1500),
    ("a mouse for 40 dollars", 40),
])
def test_reads_stated_money(text, dollars):
    assert parse(text, []).budget_dollars == dollars


@pytest.mark.parametrize("text", ["a charger for 2 laptops", "charger under 100 w", "power bank up to 10000 mah"])
def test_does_not_invent_money(text):
    assert parse(text, []).budget_dollars is None
