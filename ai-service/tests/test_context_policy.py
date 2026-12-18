from app.context_policy import filter_tool_result, is_refinement_request


def test_refinement_detection_does_not_override_comparison_scenario():
    assert is_refinement_request("show me another option")
    assert not is_refinement_request("compare these products", "comparison")
    assert not is_refinement_request("recommend a laptop")


def test_rejected_products_are_removed_from_tool_collections():
    result = filter_tool_result(
        {
            "products": [{"id": "keep"}, {"id": "reject"}],
            "recommended_product_ids": ["keep", "reject"],
            "count": 2,
        },
        {"reject"},
    )
    assert [item["id"] for item in result["products"]] == ["keep"]
    assert result["recommended_product_ids"] == ["keep"]
    assert result["excluded_product_count"] == 1
    assert result["count"] == 2


def test_shown_products_are_removed_only_when_passed_as_exclusions():
    result = filter_tool_result({"products": [{"id": "shown"}, {"id": "new"}]}, set(), {"shown"})
    assert [item["id"] for item in result["products"]] == ["new"]


def test_direct_lookup_of_rejected_product_is_blocked():
    assert "error" in filter_tool_result({"id": "reject", "name": "Private item"}, {"reject"})


def test_unrelated_tool_metadata_is_preserved():
    original = {"products": [{"id": "ok"}], "cheapest_id": "ok", "total": 1}
    assert filter_tool_result(original, {"nope"}) == original


def test_filtered_comparison_winner_does_not_reference_excluded_product():
    result = filter_tool_result(
        {"products": [{"id": "a"}, {"id": "b"}], "cheapest_id": "b"},
        {"b"},
    )
    assert [item["id"] for item in result["products"]] == ["a"]
    assert "cheapest_id" not in result
