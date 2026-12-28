# AI roadmap (status is per item; nothing is "done" without tests)

| ID | Item | Side | Status |
|---|---|---|---|
| S1 | Python analytics: forecast vs naive, anomalies, category change, reorder, RFM k-means | seller | built, unit tested |
| C1 | Agent tool build_setup (budget + stated compatibility) | customer | built, unit tested |
| E1 | English tool-selection and grounding evaluation set | both | next |
| C2 | Agent actions with confirmation: add to bag, wishlist, save setup | customer | planned |
| C3 | TF-IDF plus embedding search and similar-product ranker, measured with NDCG | customer | planned |
| C4 | Typed compatibility rules (socket, RAM type, PSU, ports) | customer | planned, needs catalog specs |
| S2 | Seller analyst agent with read-only tools over S1 | seller | planned |
| S3 | Segment to promotion proposal, margin check, human approval, audit | seller | partly built (pack publish) |
| S4 | Product data quality and review sentiment | seller | planned |
| P1 | Provider usage, latency and failure tests shown in /studio | shared | planned |
| A1 | Scheduled daily brief and low-stock job | seller | planned |

Models: Gemini for language (free tier, with provider fallback). Own models in scikit-learn for ranking,
intent, clustering and forecasting. No LLM fine-tuning before an evaluation shows a clear gap.
