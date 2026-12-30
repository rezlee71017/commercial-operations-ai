from app.tools import run_tool, tool_specs


def product(pid, name, kind, cents, stock=5, specs=None, category="Computing"):
    return {"id": pid, "name": name, "kind": kind, "category": category, "priceCents": cents, "stock": stock, "specs": specs or {}, "compatibleWith": []}


class Catalog:
    async def products(self):
        return [
            product("l1", "Laptop One", "Laptops", 90000, category="Laptops"),
            product("m1", "Small Mouse", "Mice", 2000, specs={"Connectivity": "Bluetooth"}),
            product("m2", "Mid Mouse", "Mice", 4000, specs={"Connectivity": "Bluetooth", "DPI": "8000"}),
            product("m3", "Big Mouse", "Mice", 9000, specs={"Connectivity": "Bluetooth"}),
            product("m4", "Gone Mouse", "Mice", 1000, stock=0),
            product("c1", "Tiny Charger", "Chargers", 1500, specs={"Output": "20 W"}, category="Power"),
        ]

    async def price_history(self, product_id):
        return {"lowCents": 1900, "highCents": 2300, "points": [{"daysAgo": 0, "priceCents": 2000}]}


async def run(name, args, **extra):
    return await run_tool(name, args, Catalog(), **extra)


def test_new_tools_are_declared():
    names = {spec.name for spec in tool_specs()}
    assert {"check_compatibility", "analyze_cart", "suggest_pairings", "tier_options", "gift_ideas", "price_list", "upgrade_options", "price_history"} <= names


async def test_compatibility_gives_a_reason():
    pair = (await run("check_compatibility", {"product_ids": ["c1", "l1"]}))["pairs"][0]
    assert pair["state"] == "no" and "20 W" in pair["reason"]


async def test_cart_review_uses_the_cart_from_the_request():
    out = await run("analyze_cart", {}, cart={"m2": 2}, budget_dollars=50.0)
    assert out["total_dollars"] == 80 and out["over_budget_by_dollars"] == 30
    assert out["cheaper"][0]["option"]["id"] == "m1" and out["cheaper"][0]["saves_cents"] == 4000
    assert (await run("analyze_cart", {}))["cart"] == []


async def test_pairings_tiers_and_lists_skip_out_of_stock():
    assert [p["id"] for p in (await run("suggest_pairings", {"product_id": "l1"}))["products"]] == ["m1"]
    assert [p["id"] for p in (await run("tier_options", {"product_type": "mouse"}))["products"]] == ["m1", "m2", "m3"]
    out = await run("price_list", {"items": ["mice", "drone"]})
    assert [p["id"] for p in out["products"]] == ["m1"] and out["not_found"] == ["drone"]


async def test_budget_and_exclusions_are_enforced():
    assert (await run("gift_ideas", {"budget_dollars": 500}, budget_dollars=20.0))["products"][0]["price_cents"] <= 2000
    assert "error" in await run("tier_options", {"product_type": "mouse"}, exclude={"m2"})


async def test_upgrades_are_same_kind_and_dearer():
    out = await run("upgrade_options", {"product_id": "m1"})
    assert [p["id"] for p in out["products"]] == ["m2", "m3"]


async def test_history_is_labelled_sample_data():
    out = await run("price_history", {"product_id": "m1"})
    assert out["is_sample_data"] is True and out["low_dollars"] == 19
    assert "error" in await run("price_history", {})
