"""Train the shopping-intent classifier and export it for the website.

Run from the repository root:  python ai-service/intent/train.py
Training text is synthetic (templates below). test.tsv is phrased separately and never trained on.
"""
import itertools, json, pathlib, re
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

HERE = pathlib.Path(__file__).parent
OUT = HERE.parents[1] / "app/src/design/rezalee/data/intent-model.json"

LEAD = ["", "please ", "hey ", "can you ", "could you ", "i want to ", "i need to "]
ITEMS = ["mouse", "keyboard", "headphones", "monitor", "webcam", "charger", "laptop", "speaker"]
INTENTS = {
    "show_cart": ["show my cart", "open the basket", "what is in my bag", "what did i add so far", "let me see my basket",
                  "view shopping bag", "what am i buying", "list the things in my cart", "how full is my bag", "pull up my order"],
    "review_cart": ["check my cart", "is anything missing from my basket", "review my bag before i pay", "does my cart make sense",
                    "look over what i picked", "did i forget something", "are the things in my bag a good match",
                    "double check my order", "any problems with my basket", "audit my cart"],
    "checkout": ["checkout", "pay now", "finish my order", "i am ready to buy", "place the order", "take me to payment",
                 "complete the purchase", "let us wrap this up and pay", "buy everything in my bag", "proceed to pay"],
    "build_setup": ["build me a desk setup", "plan a gaming station", "put together a travel kit", "i am setting up a home office",
                    "what do i need to start streaming", "help me equip my room for video calls", "assemble a study corner",
                    "i just moved and need a workspace", "kit me out for remote work", "make a creator bundle"],
    "find_product": ["find a {i}", "show me {i} options", "do you have a {i}", "looking for a {i}", "any good {i}",
                     "which {i} do you sell", "search for {i}", "i could use a new {i}", "got any {i} in stock", "browse {i}"],
    "watch": ["tell me when the {i} gets cheaper", "alert me if the price of the {i} drops", "watch this {i} for me",
              "ping me when the {i} is back", "keep an eye on the {i} price", "notify me about discounts on the {i}",
              "let me know when the {i} goes on sale", "follow the {i} price", "warn me once the {i} is available", "track the {i}"],
    "show_memory": ["what do you remember about me", "show my preferences", "what have you saved about me",
                    "which things do you know i own", "open my memory", "what do you know about my taste",
                    "list what you stored about me", "show my profile notes", "what did you learn about me", "my saved choices"],
}

def training_rows():
    for label, templates in INTENTS.items():
        for lead, template in itertools.product(LEAD, templates):
            for item in (ITEMS if "{i}" in template else [""]):
                yield (lead + template.replace("{i}", item)).strip(), label

def analyze(text):
    """Must stay identical to features() in intent-model.ts."""
    words = re.findall(r"[a-z0-9]+", text.lower())
    grams = ["w:" + w for w in words] + ["b:" + a + " " + b for a, b in zip(words, words[1:])]
    for w in words:
        padded = f" {w} "
        grams += ["c:" + padded[i:i + 3] for i in range(len(padded) - 2)]
    return grams

def main():
    texts, labels = zip(*training_rows())
    vectorizer = TfidfVectorizer(analyzer=analyze, min_df=2, sublinear_tf=False)
    model = LogisticRegression(alpha=0.125, max_iter=3000, class_weight="balanced")
    model.fit(vectorizer.fit_transform(texts), labels)

    test = [line.split("\t") for line in (HERE / "test.tsv").read_text().splitlines() if line.strip()]
    predicted = model.predict(vectorizer.transform([text for _, text in test]))
    correct = sum(p == label for p, (label, _) in zip(predicted, test))
    for p, (label, text) in zip(predicted, test):
        if p != label:
            print(f"  miss: {text!r} expected {label}, got {p}")
    print(f"train rows {len(texts)} | held-out {correct}/{len(test)} = {correct / len(test):.0%}")

    probe = model.predict_proba(vectorizer.transform([test[0][1]]))[0]
    OUT.write_text(json.dumps({
        "labels": list(model.classes_),
        "vocab": sorted(vectorizer.vocabulary_, key=vectorizer.vocabulary_.get),
        "idf": [round(float(v), 4) for v in vectorizer.idf_],
        "weights": [[round(float(v), 3) for v in row] for row in model.coef_],
        "bias": [round(float(v), 4) for v in model.intercept_],
        "report": {"trainRows": len(texts), "heldOut": len(test), "heldOutCorrect": int(correct)},
        "parity": {"text": test[0][1], "probabilities": [float(v) for v in probe]},
    }, separators=(",", ":")))
    print("wrote", OUT, OUT.stat().st_size // 1024, "KB")

if __name__ == "__main__":
    main()
