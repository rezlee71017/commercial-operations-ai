from pathlib import Path
import importlib.util

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "fetch_product_images.py"
spec = importlib.util.spec_from_file_location("fetch_product_images", SCRIPT)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

def test_product_parser_includes_the_expanded_catalog():
    products = module.parse_products()
    ids = {item["id"] for item in products}
    assert len(products) == 160
    assert len(ids) == 160
    assert {"ph1", "tb1", "lp1", "ac1"}.issubset(ids)

def test_per_product_queries_are_distinct():
    first = {"id": "ph1", "name": "Nova Phone 01", "kind": "Phones"}
    second = {"id": "ph2", "name": "Nova Phone 02", "kind": "Phones"}
    assert first["name"] != second["name"]
    assert module.product_queries(first)[0] != module.product_queries(second)[0]


def test_contact_sheet_includes_per_product_rejection_controls(tmp_path, monkeypatch):
    monkeypatch.setattr(module, "REVIEW", tmp_path / "review.html")
    products = module.parse_products()[:2]
    module.write_review(products, {"photos": {}})
    html = module.REVIEW.read_text(encoding="utf-8")
    assert "Reject this image" in html
    assert "Copy reject command" in html
    assert "--replace" in html


def test_existing_product_photos_have_unique_sources_and_license_records():
    import json
    credits = json.loads(module.CREDITS.read_text(encoding="utf-8"))
    photos = list(credits["photos"].values())
    source_ids = [f"{item['provider']}:{item['photo_id']}" for item in photos]
    assert len(source_ids) == len(set(source_ids))
    assert all(item.get("license") for item in photos)


def test_product_queries_include_specific_type_and_category():
    product = next(item for item in module.parse_products() if item["id"] == "ph1")
    queries = module.product_queries(product)
    assert "Phones" in queries[0]
    assert "Novaq Phone 01" in queries[0]
    assert "Phones" in queries[1]


def test_product_parser_retains_category_for_all_catalog_rows():
    products = module.parse_products()
    assert len(products) == 160
    assert all(item.get("category") for item in products)
    assert next(item for item in products if item["id"] == "lp1")["category"] == "Laptops"


def test_generated_image_manifest_keeps_category_fallbacks(tmp_path, monkeypatch):
    monkeypatch.setattr(module, "TS_OUT", tmp_path / "productImages.ts")
    module.write_ts({"a1", "ph1"})
    text = module.TS_OUT.read_text(encoding="utf-8")
    assert '"a1"' in text and '"ph1"' in text
    assert "productFallback(category: string)" in text
    assert "/products/fallback/phones.svg" in text

def test_image_candidates_must_match_product_kind_when_alt_metadata_exists():
    product = {"id": "ph1", "name": "Novaq Phone 01", "kind": "Phones", "category": "Phones"}
    assert module.candidate_relevant(product, {"alt": "smartphone on a neutral desk"})
    assert not module.candidate_relevant(product, {"alt": "wireless headphones on a neutral desk"})


def test_image_candidates_without_alt_metadata_remain_for_manual_review():
    product = {"id": "lp1", "name": "Novaq Laptop 01", "kind": "Laptops", "category": "Laptops"}
    assert module.candidate_relevant(product, {"alt": ""})


def test_product_query_has_type_focused_fallback():
    product = {"id": "lp1", "name": "Novaq Laptop 01", "kind": "Laptops", "category": "Laptops"}
    queries = module.product_queries(product)
    assert len(queries) >= 3
    assert all("laptops" in query.lower() for query in queries)

def test_phone_alt_is_accepted_in_mobile_and_power_category():
    product = {"id": "ph1", "name": "Novaq Phone 01", "kind": "Phones", "category": "Mobile & Power"}
    assert module.candidate_relevant(product, {"alt": "smartphone isolated on a neutral background"})
