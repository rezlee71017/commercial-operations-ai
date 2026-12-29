"""Our own intent model: TF-IDF features + logistic regression, trained at start-up (CPU, about a second)."""
import re
from difflib import get_close_matches
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline, make_union

from app.nlu.training_data import examples

# A whole amount such as "1,200" or "1.5k" that is not a measurement ("100 w", "27 inch").
_AMOUNT = r"(\d+(?:,\d{3})*(?:\.\d+)?(?:k\b)?)(?![\d,]|\.\d)(?!\s*(?:hz|inch|gb|tb|w\b|mah))"
_MONEY = re.compile(r"(?:under|below|less than|up to|max(?:imum)?|budget(?: of| is)?)\s*\$?\s*" + _AMOUNT + r"(?:\s*(?:dollars|usd|bucks|\$))?"
    r"|\$\s*" + _AMOUNT +
    r"|" + _AMOUNT + r"\s*(?:dollars|usd|bucks)\b")


@dataclass
class Parsed:
    intent: str
    confidence: float
    kind: str | None
    brand: str | None
    budget_dollars: float | None
    unexplained: list[str]


@lru_cache(maxsize=1)
def _classifier():
    features = make_union(
        TfidfVectorizer(ngram_range=(1, 2)),
        TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 4)),  # tolerates typos
    )
    model = make_pipeline(features, LogisticRegression(alpha=0.1, max_iter=1000))
    texts, labels = examples()
    model.fit([t.lower() for t in texts], labels)
    return model


def _forms(kind: str) -> list[str]:
    """'Headphones' also matches 'headphone'; 'Mice' also matches 'mouse'."""
    word = kind.lower()
    irregular = {"mice": ["mouse"], "watches": ["watch"], "switches": ["switch"]}
    single = irregular.get(word) or ([word[:-1]] if word.endswith("s") else [word + "s"])
    return [word, *single]


def parse(message: str, products: list[dict[str, Any]]) -> Parsed:
    text = " ".join(message.lower().split())

    budget = None
    money = _MONEY.search(text)
    if money:
        raw = next(group for group in money.groups() if group).replace(",", "")
        budget = float(raw.removesuffix("k")) * (1000 if raw.endswith("k") else 1)
        text = text[: money.start()] + " BUDGET " + text[money.end():]

    kind = brand = None
    kinds = sorted({str(p.get("kind") or "") for p in products} - {""}, key=len, reverse=True)
    for name in kinds:
        for form in _forms(name):
            pattern = rf"\b{re.escape(form)}\b"
            if re.search(pattern, text):
                kind = kind or name
                text = re.sub(pattern, "PRODUCT", text)
    if not kind:  # typos such as "headphonez"
        forms = {form: name for name in kinds for form in _forms(name)}
        for word in re.findall(r"[a-z]{5,}", text):
            close = get_close_matches(word, forms, n=1, cutoff=0.85)
            if close:
                kind = forms[close[0]]
                text = re.sub(rf"\b{word}\b", "PRODUCT", text)
                break
    for name in {str(p.get("brand") or "") for p in products} - {""}:
        pattern = rf"\b{re.escape(name.lower())}\b"
        if re.search(pattern, text):
            brand = brand or name
            text = re.sub(pattern, "BRAND", text)

    model = _classifier()
    probabilities = model.predict_proba([text.lower()])[0]
    best = int(probabilities.argmax())

    # Words the local path cannot honour (e.g. "waterproof", "for running").
    known = set("show me find i need a an the looking for do you have any recommend what sell cheap "
                "want to buy list your suggest good in stock please hi hey can think ok so some "
                "are there what available got any me my".split())
    words = re.findall(r"[a-z]+", text.replace("PRODUCT", " ").replace("BRAND", " ").replace("BUDGET", " "))
    unexplained = [w for w in words if w not in known]

    return Parsed(str(model.classes_[best]), float(probabilities[best]), kind, brand, budget, unexplained)
