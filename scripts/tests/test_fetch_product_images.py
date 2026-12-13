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
