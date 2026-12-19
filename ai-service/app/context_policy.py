"""Deterministic server-side policy for customer conversation context.

Browser-provided product IDs are hints only. This module prevents the model from
seeing/recommending products the customer rejected, and avoids repeating products
for explicit refinement requests without interfering with comparison questions.
"""
from __future__ import annotations

import re
from typing import Any

# --- text normalisation (Persian/Arabic variants, ZWNJ, diacritics) ------------------------------
_CHAR_MAP = str.maketrans({"\u064a": "\u06cc", "\u0649": "\u06cc", "\u0643": "\u06a9"})
_STRIP_CHARS = re.compile("[\u200c\u200d\u200e\u200f\u0640\u064b-\u065f\u0670]")


def normalize_text(message: str) -> str:
    text = _STRIP_CHARS.sub("", message.translate(_CHAR_MAP))
    return re.sub(r"\s+", " ", text).strip().lower()


# --- English ------------------------------------------------------------------------------------
# A comparison / verdict question is never a refinement, even if it contains "cheaper" or "better".
_EN_COMPARE = re.compile(
    r"\bwhich(?:\s+one)?\s+(?:is|are)\s+(?:the\s+)?(?:better|cheaper|best|faster|worse)\b"
    r"|\bwhat(?:'s|\s+is|\s+are)\s+(?:the\s+)?(?:better|cheaper|best|faster)\b[^?]*\b(?:or|vs\.?|versus)\b"
    r"|\b(?:compare|comparing|comparison)\b"
    r"|\bdifferences?\s+between\b"
    r"|\b(?:vs\.?|versus)(?:\s|$)"
    r"|^\s*(?:is|are|does|do)\b(?!\s+there\b)[^?]*\b(?:better|cheaper|faster)\b[^?]*\bthan\b",
    re.IGNORECASE,
)
_EN_REFINE = re.compile(
    r"\b(?:cheaper|lower\s+price|less\s+expensive|another|different|alternatives?|other\s+options?|"
    r"more\s+options?|show\s+more|anything\s+else|similar\s+but|something\s+(?:else|better|bigger|larger)|"
    r"anything\s+better|(?:a\s+)?better\s+(?:one|option|alternative|version)s?|"
    r"bigger|larger|higher\s+(?:tier|end)|without)\b",
    re.IGNORECASE,
)

# --- Persian (text is normalised first: no ZWNJ, Arabic yeh/kaf mapped to Persian) ---------------
_FA_COMPARE = re.compile(
    r"(?:کدام|کدوم).*(?:بهتر|ارزان ?تر|ارزون ?تر|مناسب ?تر)"
    r"|مقایسه"
    r"|(?:فرق|تفاوت) (?:بین|این|اون)"
)
_FA_NOUN = r"(?:چیز|مورد|گزینه|مدل|محصول|مارک|برند)"
_FA_REFINE = re.compile(
    r"ارزان ?تر|ارزون ?تر|کم ?قیمت ?تر|قیمت (?:کمتر|پایین ?تر)"
    rf"|{_FA_NOUN}(?:ی)? دیگ(?:ه|ر)(?:ای)?"
    r"|یکی دیگ(?:ه|ر)"
    rf"|{_FA_NOUN}(?:ی)? (?:بهتر|متفاوت)"
    r"|جایگزین|به ?جای این|غیر از این"
)

_PRODUCT_REF_KEYS = ("id", "product_id", "productId", "a", "b")


_WITHOUT = re.compile(r"\bwithout\s+([a-z0-9][a-z0-9 '&-]{0,40})", re.IGNORECASE)
RefinementKind = str  # "cheaper" | "without" | "else" | "bigger"


def classify_refinement(message: str, scenario: str | None = None) -> str | None:
    """Map an explicit refinement onto a deterministic kind. Comparisons return None."""
    if not is_refinement_request(message, scenario):
        return None
    text = normalize_text(message)
    if _WITHOUT.search(text):
        return "without"
    if re.search(r"\b(?:bigger|larger|higher\s+(?:tier|end)|something\s+bigger)\b", text):
        return "bigger"
    if re.search(r"\b(?:cheaper|lower\s+price|less\s+expensive)\b", text):
        return "cheaper"
    return "else"


def extract_without_term(message: str) -> str | None:
    match = _WITHOUT.search(normalize_text(message))
    if not match:
        return None
    term = match.group(1).strip(" -")
    return term[:80] if term else None


def apply_session_refinement(
    message: str,
    scenario: str | None,
    shown_ids: list[str],
    rejected_ids: list[str],
    budget_cents: int | None,
    last_proposal_ids: list[str],
    last_max_price_cents: int | None,
    excluded_terms: list[str],
) -> tuple[list[str], list[str], int | None, list[str], str | None]:
    """Fold session memory into the exclusion lists the recursive catalog filter already uses."""
    kind = classify_refinement(message, scenario)
    shown = list(shown_ids)
    rejected = list(rejected_ids)
    terms = list(excluded_terms)
    budget = budget_cents
    if kind in {"cheaper", "without", "else", "bigger"}:
        for product_id in last_proposal_ids:
            if product_id not in shown:
                shown.append(product_id)
    if kind == "cheaper" and last_max_price_cents is not None and (budget is None or budget > last_max_price_cents - 1):
        budget = max(1, last_max_price_cents - 1)
    if kind == "without":
        term = extract_without_term(message)
        if term and term not in terms:
            terms.append(term)
    return shown, rejected, budget, terms[:10], kind


def is_refinement_request(message: str, scenario: str | None = None) -> bool:
    """Whether shown-product exclusions should apply to this request."""
    if scenario == "comparison":
        return False
    text = normalize_text(message)
    if not text:
        return False
    if _EN_COMPARE.search(text) or _FA_COMPARE.search(text):
        return False
    return bool(_EN_REFINE.search(text) or _FA_REFINE.search(text))


def _is_excluded_item(value: Any, excluded: set[str]) -> bool:
    """A dict that refers to an excluded product by id / product_id / pair keys a, b."""
    if not isinstance(value, dict):
        return False
    return any(isinstance(value.get(key), str) and value[key] in excluded for key in _PRODUCT_REF_KEYS)


def _strip(value: Any, excluded: set[str], counter: list[int]) -> Any:
    """Recursively copy `value`, dropping every excluded product reference at any depth."""
    if isinstance(value, list):
        kept: list[Any] = []
        for item in value:
            if _is_excluded_item(item, excluded):
                counter[0] += 1
                continue
            kept.append(_strip(item, excluded, counter))
        return kept
    if isinstance(value, dict):
        out: dict[str, Any] = {}
        for key, item in value.items():
            if _is_excluded_item(item, excluded):  # e.g. {"winner": {"id": "x"}}
                counter[0] += 1
                continue
            if isinstance(item, str) and key.endswith("_id") and item in excluded:  # cheapest_id, ...
                continue
            if key.endswith("_ids") and isinstance(item, list):  # product_ids, recommended_product_ids
                out[key] = [entry for entry in item if not (isinstance(entry, str) and entry in excluded)]
                continue
            out[key] = _strip(item, excluded, counter)
        return out
    return value


def filter_tool_result(
    result: dict[str, Any],
    rejected_ids: set[str],
    shown_ids: set[str] | None = None,
) -> dict[str, Any]:
    """Filter product-bearing data before a tool result is returned to the LLM.

    The whole structure is walked recursively, so nested objects such as
    {"winner": {"id": ...}} or comparison pairs cannot bypass the exclusion.
    A direct lookup of an excluded product becomes a neutral policy result.
    """
    excluded = set(rejected_ids) | set(shown_ids or set())
    if not excluded:
        return result

    direct_id = result.get("id")
    if isinstance(direct_id, str) and direct_id in excluded:
        return {"error": "That catalog item is excluded by the customer's current preferences."}

    counter = [0]
    filtered = _strip(result, excluded, counter)
    if counter[0]:
        filtered["excluded_product_count"] = filtered.get("excluded_product_count", 0) + counter[0]
    return filtered
