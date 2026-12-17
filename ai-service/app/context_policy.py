"""Deterministic server-side policy for customer conversation context.

Browser-provided product IDs are hints only. This module prevents the model from
seeing/recommending products the customer rejected, and avoids repeating products
for explicit refinement requests without interfering with comparison scenarios.
"""
from __future__ import annotations

import re
from typing import Any

_REFINEMENT = re.compile(
    r"\b(?:cheaper|lower\s+price|less\s+expensive|better|another|different|alternative|other\s+option|"
    r"more\s+options?|show\s+more|anything\s+else|similar\s+but)\b",
    re.IGNORECASE,
)
_PRODUCT_LIST_KEYS = frozenset({"products", "items", "alternatives", "recommendations", "results"})
_SINGLE_PRODUCT_KEYS = frozenset({"product", "recommended_product", "recommendation"})


def is_refinement_request(message: str, scenario: str | None = None) -> bool:
    """Whether shown-product exclusions should apply to this request."""
    if scenario == "comparison":
        return False
    return bool(_REFINEMENT.search(message))


def _product_id(value: Any) -> str | None:
    if isinstance(value, dict):
        candidate = value.get("id")
        return candidate if isinstance(candidate, str) else None
    return None


def filter_tool_result(
    result: dict[str, Any],
    rejected_ids: set[str],
    shown_ids: set[str] | None = None,
) -> dict[str, Any]:
    """Filter product-bearing tool fields before they are returned to the LLM.

    Only recognized product collections are filtered; metadata and comparison
    metrics remain intact. A direct lookup of an excluded product becomes a
    neutral policy result rather than leaking the product back into the prompt.
    """
    shown_ids = shown_ids or set()
    excluded = rejected_ids | shown_ids
    if not excluded:
        return result

    direct_id = result.get("id")
    if isinstance(direct_id, str) and direct_id in excluded:
        return {"error": "That catalog item is excluded by the customer's current preferences."}

    filtered = dict(result)
    for key in _PRODUCT_LIST_KEYS:
        value = filtered.get(key)
        if isinstance(value, list):
            kept = [item for item in value if _product_id(item) not in excluded]
            filtered[key] = kept
            if len(kept) != len(value):
                filtered["excluded_product_count"] = filtered.get("excluded_product_count", 0) + len(value) - len(kept)
    for key in _SINGLE_PRODUCT_KEYS:
        value = filtered.get(key)
        if _product_id(value) in excluded:
            filtered.pop(key, None)
            filtered["excluded_product_count"] = filtered.get("excluded_product_count", 0) + 1
    # Tools may return IDs separately from product objects or as comparison winners.
    for key in ("product_ids", "recommended_product_ids"):
        value = filtered.get(key)
        if isinstance(value, list):
            kept = [item for item in value if not isinstance(item, str) or item not in excluded]
            filtered[key] = kept
    for key in ("cheapest_id", "best_value_id", "product_id"):
        value = filtered.get(key)
        if isinstance(value, str) and value in excluded:
            filtered.pop(key, None)
    return filtered
