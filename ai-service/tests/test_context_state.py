import pytest
from pydantic import ValidationError

from app.schemas import AssistantContext


def test_accepts_conversation_state():
    context = AssistantContext(rejected_product_ids=["a"], shown_product_ids=["b"], scenario="comparison")
    assert context.rejected_product_ids == ["a"]


def test_bounds_conversation_state():
    with pytest.raises(ValidationError):
        AssistantContext(shown_product_ids=[f"p{i}" for i in range(21)])
