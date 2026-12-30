"""The Python compatibility rules must answer exactly like the website (fixture written by npm test)."""
import json
from pathlib import Path

import pytest

from app.compat import check_fit

HERE = Path(__file__).parent
CATALOG = HERE.parent.parent / "app" / "src" / "data" / "products.json"
FIXTURE = json.loads((HERE / "fixtures" / "fit_parity.json").read_text(encoding="utf-8"))


@pytest.mark.skipif(not CATALOG.exists(), reason="needs the web app's catalog file")
def test_every_pair_matches_the_website():
    by_id = {p["id"]: p for p in json.loads(CATALOG.read_text(encoding="utf-8"))}
    ids = FIXTURE["ids"]
    assert set(ids) == set(by_id)
    code = {"works": "w", "condition": "c", "no": "n", "independent": "i", "unknown": "u"}
    wrong = []
    for i, (first, row) in enumerate(zip(ids, FIXTURE["rows"])):
        for second, expected in zip(ids[i + 1:], row):
            if code[check_fit(by_id[first], by_id[second])["state"]] != expected:
                wrong.append((first, second, expected))
    assert wrong == []
    for first, second, reason in FIXTURE["reasons"]:
        assert check_fit(by_id[first], by_id[second])["reason"] == reason
