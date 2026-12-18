"""Training sentences for the intent model.

Product, brand and money words are replaced by placeholders before classification,
so the model learns how people ask and does not depend on today's catalog.
These are hand-written and synthetic, not real customer messages.
"""

_PREFIXES = ["", "hi, ", "please ", "hey can you ", "i think ", "ok so "]

_PHRASES = {
    "search": [
        "show me PRODUCT", "find PRODUCT", "i need a PRODUCT", "looking for a PRODUCT",
        "do you have any PRODUCT", "recommend a PRODUCT", "what PRODUCT do you sell",
        "cheap PRODUCT BUDGET", "a PRODUCT BUDGET", "i want to buy a PRODUCT",
        "BRAND PRODUCT", "list your PRODUCT", "suggest a good PRODUCT", "any PRODUCT in stock",
    ],
    "compare": [
        "compare these two", "compare these PRODUCT", "which is better", "which PRODUCT is better",
        "difference between these", "what is the difference between these PRODUCT",
        "compare BRAND and BRAND", "this one versus that one", "which one should i pick",
        "put them side by side", "how do these differ", "compare them",
        "PRODUCT or PRODUCT", "should i get this or that", "which one wins",
    ],
    "bundle": [
        "build a setup", "build me a home office setup", "make me a creator kit",
        "i want a travel bundle", "put together a desk setup", "create a bundle BUDGET",
        "what do i need for a gaming setup", "a starter kit for streaming",
        "bundle a PRODUCT with accessories", "complete setup for my room",
        "package for remote work", "assemble a study kit BUDGET",
    ],
    "other": [
        "what is your return policy", "where is my order", "how long does delivery take",
        "do you offer a warranty", "i want to cancel my order", "who are you", "thank you",
        "hello", "how do i pay", "talk to a human", "what is the weather today",
        "can i change my address", "my package arrived broken", "tell me a joke",
        "what is your number", "how can i contact you", "your email address", "good evening",
        "good night", "do you deliver to my country",
    ],
}


def examples() -> tuple[list[str], list[str]]:
    texts, labels = [], []
    for intent, phrases in _PHRASES.items():
        for phrase in phrases:
            for prefix in _PREFIXES:
                texts.append(prefix + phrase)
                labels.append(intent)
    return texts, labels
