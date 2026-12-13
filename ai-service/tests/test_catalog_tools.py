from app.tools import run_tool


class Catalog:
    async def products(self):
        return [
            {"id": "laptop-a", "name": "VelaBook 14", "brand": "Vela", "kind": "Laptops", "category": "Laptops", "priceCents": 120000, "stock": 8, "specs": {"RAM": "16 GB", "Display": "14-inch OLED"}, "strengths": ["Portable workstation"], "compatibleWith": ["dock-a"]},
            {"id": "laptop-b", "name": "VelaBook Pro 16", "brand": "Vela", "kind": "Laptops", "category": "Laptops", "priceCents": 180000, "stock": 2, "specs": {"RAM": "32 GB", "Display": "16-inch IPS"}, "strengths": ["High-memory workflow"], "compatibleWith": ["dock-a"]},
            {"id": "mouse-a", "name": "Kite Wireless Mouse", "brand": "Kite", "kind": "Mice", "category": "Peripherals", "priceCents": 2900, "stock": 12, "specs": {"Sensor": "Optical", "Connection": "Bluetooth"}, "compatibleWith": []},
        ]


async def test_search_indexes_brand_kind_and_specs():
    catalog = Catalog()
    brand = await run_tool("search_products", {"query": "Vela"}, catalog)
    assert {item["id"] for item in brand["products"]} == {"laptop-a", "laptop-b"}
    spec = await run_tool("search_products", {"query": "OLED"}, catalog)
    assert [item["id"] for item in spec["products"]] == ["laptop-a"]
    kind = await run_tool("search_products", {"query": "mice"}, catalog)
    assert [item["id"] for item in kind["products"]] == ["mouse-a"]


async def test_compare_returns_brand_kind_specs_and_compatibility_without_cost():
    result = await run_tool("compare_products", {"product_ids": ["laptop-a", "laptop-b"]}, Catalog())
    first = result["products"][0]
    assert first["brand"] == "Vela" and first["kind"] == "Laptops"
    assert first["specs"]["RAM"] == "16 GB"
    assert "cost" not in first and "margin" not in first
