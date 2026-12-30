# Phase 01 changelog: customer intelligence

- The Python agent has eight new read-only tools: compatibility with reasons, cart review, pairing,
  good/better/best, gift ideas, shopping-list pricing, upgrade options and sample price history.
- The Python agent uses the same compatibility rules as the website. A test compares every catalog pair.
- AI Mode gives upgrade advice: "what should I upgrade?", "upgrade my setup", "upgrade my mouse".
- Product pages and AI Mode show a 12-week price history. It is generated sample data and labelled as such.
  Price alerts still use only the current listed price.
- New endpoint: `GET /api/price-history?id=<product id>`.
