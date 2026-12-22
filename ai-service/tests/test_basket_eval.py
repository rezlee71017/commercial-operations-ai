import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location("basket_eval", Path(__file__).parents[1] / "evals" / "basket_eval.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


def test_rules_beat_popularity_on_a_clear_pattern():
    noise = [["z", "y"]] * 6
    result = mod.evaluate((noise + [["a", "b"]] * 2) * 5, k=1)
    assert result["cases"] > 0
    assert result["bought_together"] >= result["best_sellers"]
