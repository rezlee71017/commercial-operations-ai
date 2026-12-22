"""Is "bought together" better than just suggesting best sellers? Hit rate@5 on the newest 20% of orders.

Run with the site running:  python ai-service/evals/basket_eval.py [site_url]
Set OPERATOR_TOKEN if the site requires it. Order history is mostly synthetic, so this checks the
method, not real customer behaviour.
"""
import json
import os
import sys
import urllib.request
from collections import Counter


def evaluate(baskets: list[list[str]], k: int = 5) -> dict:
    cut = int(len(baskets) * 0.8)
    train, test = baskets[:cut], baskets[cut:]
    popular = Counter(i for b in train for i in b)
    together: dict[str, Counter] = {}
    for b in train:
        for a in b:
            together.setdefault(a, Counter()).update(x for x in b if x != a)
    cases = rule_hits = popular_hits = 0
    for b in test:
        if len(b) < 2:
            continue
        for seen in b:
            rest = set(b) - {seen}
            top = [i for i, _ in popular.most_common(k + 1) if i != seen][:k]
            rec = [i for i, _ in together.get(seen, Counter()).most_common(k)]
            rec += [i for i in top if i not in rec][: k - len(rec)]
            cases += 1
            rule_hits += bool(rest & set(rec))
            popular_hits += bool(rest & set(top))
    return {"cases": cases, "bought_together": round(rule_hits / cases, 3) if cases else None,
            "best_sellers": round(popular_hits / cases, 3) if cases else None}


if __name__ == "__main__":
    base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
    token = os.environ.get("OPERATOR_TOKEN")
    req = urllib.request.Request(f"{base}/api/operator/demand", headers={"Authorization": f"Bearer {token}"} if token else {})
    with urllib.request.urlopen(req, timeout=60) as res:
        print(json.dumps(evaluate(json.load(res)["baskets"]), indent=2))
