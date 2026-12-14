"""Accuracy of the intent model on sentences that are not in the training data.  Run: python -m scripts.eval_nlu"""
from pathlib import Path

from app.nlu.model import parse

KINDS = ["Headphones", "Earbuds", "Phones", "Laptops", "Tablets", "Monitors", "Keyboards", "Chargers", "Cameras"]


def main() -> float:
    products = [{"kind": kind} for kind in KINDS]
    rows = [line.split("\t", 1) for line in (Path(__file__).parents[1] / "evals" / "nlu_eval.tsv").read_text(encoding="utf-8").splitlines() if line]
    wrong = []
    for expected, text in rows:
        result = parse(text, products)
        if result.intent != expected:
            wrong.append(f"  {text!r}: expected {expected}, got {result.intent} ({result.confidence:.0%})")
    accuracy = 1 - len(wrong) / len(rows)
    print(f"accuracy {accuracy:.0%} on {len(rows)} held-out sentences")
    print("\n".join(wrong))
    return accuracy


if __name__ == "__main__":
    main()
