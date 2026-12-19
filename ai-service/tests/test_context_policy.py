import pytest

from app.context_policy import filter_tool_result, is_refinement_request


# ---- refinement detection: existing behaviour -------------------------------------------------
def test_refinement_detection_does_not_override_comparison_scenario():
    assert is_refinement_request("show me another option")
    assert not is_refinement_request("compare these products", "comparison")
    assert not is_refinement_request("show me another option", "comparison")
    assert not is_refinement_request("recommend a laptop")


@pytest.mark.parametrize("message", [
    "show me something cheaper",
    "Show me another option",
    "anything else?",
    "I want something better",
    "show me a better one",
    "Is there anything cheaper than this?",
    "any alternatives?",
    "show more options",
])
def test_english_refinements_are_detected(message):
    assert is_refinement_request(message)


# ---- A1: comparison / verdict questions are not refinements -----------------------------------
@pytest.mark.parametrize("message", [
    "which is better, A or B?",
    "Which is better, the Nova 14 or the Atlas 16?",
    "Which one is cheaper: the Nova or the Atlas?",
    "which is better?",
    "What's better, A or B?",
    "Is the Nova a better pick than the Atlas?",
    "Is the Nova cheaper than the Atlas?",
    "A vs B, which one?",
    "What is the difference between these two?",
    "compare these two laptops",
    "Which is better for gaming?",
])
def test_comparison_questions_are_not_refinements(message):
    assert not is_refinement_request(message)


# ---- A3: Persian -------------------------------------------------------------------------------
@pytest.mark.parametrize("message", [
    "یه گزینه ارزان\u200cتر نشون بده",   # with ZWNJ
    "ارزانتر میخوام",                      # no ZWNJ
    "یه مدل ارزان تر",                    # with space
    "یه مورد دیگه نشون بده",
    "گزینه\u200cی دیگه\u200cای دارید؟",
    "يكي ديگه",                            # Arabic yeh / kaf variants
    "یه چیز بهتر نشونم بده",
    "یه چیز متفاوت میخوام",
    "جایگزین پیشنهاد بده",
])
def test_persian_refinements_are_detected(message):
    assert is_refinement_request(message)


@pytest.mark.parametrize("message", [
    "کدوم بهتره؟",
    "کدوم ارزان\u200cتره؟",
    "کدام یک مناسب\u200cتر است؟",
    "فرق این دو تا چیه؟",
    "مقایسه این دو گوشی",
    "این گوشی باتری خوبی داره؟",
    "",
])
def test_persian_non_refinements(message):
    assert not is_refinement_request(message)


def test_persian_refinement_still_blocked_in_comparison_scenario():
    assert not is_refinement_request("یه گزینه ارزان\u200cتر نشون بده", "comparison")


# ---- tool result filtering: existing behaviour ------------------------------------------------
def test_rejected_products_are_removed_from_tool_collections():
    result = filter_tool_result(
        {"products": [{"id": "keep"}, {"id": "reject"}], "recommended_product_ids": ["keep", "reject"], "count": 2},
        {"reject"},
    )
    assert [item["id"] for item in result["products"]] == ["keep"]
    assert result["recommended_product_ids"] == ["keep"]
    assert result["excluded_product_count"] == 1
    assert result["count"] == 2


def test_shown_products_are_removed_only_when_passed_as_exclusions():
    result = filter_tool_result({"products": [{"id": "shown"}, {"id": "new"}]}, set(), {"shown"})
    assert [item["id"] for item in result["products"]] == ["new"]
    untouched = filter_tool_result({"products": [{"id": "shown"}, {"id": "new"}]}, set(), set())
    assert len(untouched["products"]) == 2


def test_direct_lookup_of_rejected_product_is_blocked():
    assert "error" in filter_tool_result({"id": "reject", "name": "Private item"}, {"reject"})


def test_unrelated_tool_metadata_is_preserved():
    original = {"products": [{"id": "ok"}], "cheapest_id": "ok", "total": 1}
    assert filter_tool_result(original, {"nope"}) == original


def test_filtered_comparison_winner_does_not_reference_excluded_product():
    result = filter_tool_result({"products": [{"id": "a"}, {"id": "b"}], "cheapest_id": "b"}, {"b"})
    assert [item["id"] for item in result["products"]] == ["a"]
    assert "cheapest_id" not in result


# ---- A2: nested objects --------------------------------------------------------------------------
def test_nested_winner_object_is_filtered():
    result = filter_tool_result({"winner": {"id": "bad", "name": "X"}, "total": 2}, {"bad"})
    assert "winner" not in result
    assert result["total"] == 2 and result["excluded_product_count"] == 1


def test_nested_object_two_levels_deep_is_filtered():
    result = filter_tool_result({"comparison": {"verdict": {"winner": {"id": "bad"}}, "note": "ok"}}, {"bad"})
    assert result["comparison"] == {"verdict": {}, "note": "ok"}


def test_products_nested_inside_list_entries_are_filtered():
    data = {"products": [{"id": "keep", "bundle": {"items": [{"id": "bad"}, {"id": "fine"}]}}]}
    result = filter_tool_result(data, {"bad"})
    assert result["products"][0]["bundle"]["items"] == [{"id": "fine"}]


def test_any_key_holding_a_product_object_is_filtered():
    result = filter_tool_result({"best_pick": {"id": "bad"}, "runner_up": {"id": "good"}}, {"bad"})
    assert "best_pick" not in result and result["runner_up"] == {"id": "good"}


def test_compatibility_pairs_do_not_leak_excluded_ids():
    data = {
        "products": [{"id": "a"}, {"id": "b"}],
        "compatibility": [{"a": "a", "b": "b", "listed_as_compatible": True}],
    }
    result = filter_tool_result(data, {"b"})
    assert result["compatibility"] == []
    assert "b" not in str(result["products"])


def test_nested_id_lists_and_scalar_id_keys_are_filtered():
    data = {"group": {"product_ids": ["x", "bad"], "best_value_id": "bad", "cheapest_id": "x"}}
    result = filter_tool_result(data, {"bad"})
    assert result["group"] == {"product_ids": ["x"], "cheapest_id": "x"}


def test_input_is_not_mutated():
    data = {"winner": {"id": "bad"}, "products": [{"id": "bad"}, {"id": "ok"}]}
    snapshot = {"winner": {"id": "bad"}, "products": [{"id": "bad"}, {"id": "ok"}]}
    filter_tool_result(data, {"bad"})
    assert data == snapshot
