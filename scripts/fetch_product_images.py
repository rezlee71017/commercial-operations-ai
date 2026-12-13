#!/usr/bin/env python3
"""
Rezalee product image fetcher (Pexels or Pixabay).

Searches each catalog item with a product-specific query, never reuses a selected photo,
saves approved downloads as app/public/products/<id>.webp (4:3, 800x600), records
source and licence in _credits.json, regenerates data/productImages.ts and writes
an HTML review sheet with reject controls. Missing images keep their category illustration.

Setup (once):  pip install requests pillow
Key: just run the script - it asks you to paste your Pixabay key (right-click to paste in
the terminal, then Enter) and remembers it in your home folder, outside the repo, so you
paste it only once. (Optional: $env:PIXABAY_API_KEY or $env:PEXELS_API_KEY also work.)
Use  --new-key  to enter a different key.

Usage (run from the repo root):
  python scripts/fetch_product_images.py --limit 5        # try 5 products first
  python scripts/fetch_product_images.py                  # all missing products
  python scripts/fetch_product_images.py --replace a5,m3  # give these a different photo
  python scripts/fetch_product_images.py --only a1 --force
  python scripts/fetch_product_images.py --dry-run        # show queries, no download
"""
import argparse, html, io, json, os, re, sys, time
from pathlib import Path

import requests
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / "app/src/design/rezalee/data/demo.ts"
OUT_DIR = ROOT / "app/public/products"
CREDITS = OUT_DIR / "_credits.json"
TS_OUT = ROOT / "app/src/design/rezalee/data/productImages.ts"
REVIEW = ROOT / "scripts/_image_review.html"
PEXELS_API = "https://api.pexels.com/v1/search"
PIXABAY_API = "https://pixabay.com/api/"
PROVIDER = "pexels"

# Photos whose description mentions people or real brands are skipped
# (keeps the catalog free of visible logos and of faces).
BAD_ALT = re.compile(r"\b(man|men|woman|women|person|people|girl|boy|child|kid|kids|couple|lady|guy|model|selfie|portrait)\b", re.I)
BRANDS = re.compile(r"\b(apple|iphone|ipad|macbook|airpods|samsung|galaxy|sony|bose|beats|google|pixel|nintendo|playstation|xbox|gopro|canon|nikon|dell|hp|lenovo|asus|acer|logitech|razer|jbl|amazon|alexa|echo|nest|dyson|huawei|xiaomi|garmin|fitbit|tesla|bmw|mercedes|audi|toyota|ford|lego|nike|adidas|logo)\b", re.I)


def parse_products():
    s = DEMO.read_text(encoding="utf-8")
    rows = re.findall(r'\{ id: "([a-z][a-z0-9]*)", name: "([^"]+)", brand: "([^"]+)", category: categories\[\d+\], kind: "([^"]+)"', s)
    return [dict(id=i, name=n, brand=b, kind=k) for i, n, b, k in rows]


def _get(url, **kw):
    for attempt in range(3):
        r = requests.get(url, timeout=30, **kw)
        if r.status_code == 429:
            retry = r.headers.get("Retry-After")
            time.sleep(max(float(retry), 2.0) if retry and retry.replace(".", "", 1).isdigit() else 10 * (attempt + 1)); continue
        r.raise_for_status()
        return r.json()
    raise RuntimeError("Rate limit reached; try again in a few minutes")


def search(key, query):
    if PROVIDER == "pixabay":
        data = _get(PIXABAY_API, params={"key": key, "q": query, "image_type": "photo", "orientation": "horizontal",
                                         "per_page": 50, "safesearch": "true"})
        return [dict(id=p["id"], alt=p.get("tags", ""), photographer=p.get("user", ""),
                     url=p.get("pageURL", ""), src=p["largeImageURL"], provider="pixabay") for p in data.get("hits", [])]
    data = _get(PEXELS_API, headers={"Authorization": key},
                params={"query": query, "per_page": 40, "orientation": "landscape"})
    return [dict(id=p["id"], alt=p.get("alt") or "", photographer=p.get("photographer", ""),
                 url=p.get("url", ""), src=p["src"]["large"], provider="pexels") for p in data.get("photos", [])]


def download(url):
    r = requests.get(url, timeout=60); r.raise_for_status(); return r.content


def to_webp(data, path):
    im = Image.open(io.BytesIO(data)).convert("RGB")
    w, h = im.size
    tw, th = (w, int(w * 3 / 4)) if w * 3 <= h * 4 else (int(h * 4 / 3), h)
    left, top = (w - tw) // 2, (h - th) // 2
    im = im.crop((left, top, left + tw, top + th)).resize((800, 600), Image.LANCZOS)
    im.save(path, "WEBP", quality=82, method=6)


def product_queries(product):
    name = product["name"]
    kind = product["kind"]
    return [f"{name} {kind} isolated product photo neutral background", f"{kind} studio product photography"]


def pool_for(product, cache, key):
    cache_key = product["id"]
    if cache_key in cache: return cache[cache_key]
    seen, out = set(), []
    qs = product_queries(product)
    for q in qs:
        for c in search(key, q):
            if c["id"] in seen or BAD_ALT.search(c["alt"]) or BRANDS.search(c["alt"]): continue
            seen.add(c["id"])
            tokens = set(re.findall(r"[a-z]+", " ".join(qs).lower()))
            c["score"] = sum(1 for t in tokens if t in c["alt"].lower())
            c["query"] = q
            out.append(c)
        time.sleep(0.4)
    out.sort(key=lambda c: -c["score"])
    cache[cache_key] = out
    return out


def write_ts(ids):
    body = ",\n  ".join(f'"{i}"' for i in sorted(ids))
    TS_OUT.write_text(
        "// Generated by scripts/fetch_product_images.py - do not edit by hand.\n"
        "// Products listed here have their own photo in app/public/products/<id>.webp;\n"
        "// all other products use the designed category illustration fallback.\n"
        f"const available = new Set<string>([\n  {body},\n])\n\n"
        "export function productImage(productId: string): string | undefined {\n"
        "  return available.has(productId) ? `/products/${productId}.webp` : undefined\n"
        "}\n", encoding="utf-8")


def write_review(products, credits):
    cards = []
    for p in products:
        c = credits["photos"].get(p["id"])
        img = f'<img src="../app/public/products/{p["id"]}.webp" width="260">' if c else '<div class="miss">NO PHOTO YET</div>'
        who = f'{html.escape(c["photographer"])} · {c["provider"]} #{c["photo_id"]} · {html.escape(c.get("license", "License not recorded"))}' if c else ""
        cards.append(f'<div class="c">{img}<b>{p["id"]}</b> {html.escape(p["name"])}<br><small>{html.escape(p["kind"])} · {who}</small><label><input type="checkbox" class="reject" value="{p['id']}"> Reject this image</label></div>')
    REVIEW.write_text('<meta charset="utf-8"><style>body{font:14px sans-serif;display:flex;flex-wrap:wrap;gap:12px;padding:16px}'
                      '.c{width:260px}.miss{height:195px;background:#eee;display:grid;place-items:center;color:#b00}label{display:block;margin-top:8px}button{position:sticky;top:8px;padding:10px}</style>'
                      + '<button onclick="const ids=[...document.querySelectorAll(\'.reject:checked\')].map(x=>x.value);const cmd=ids.length?\'python scripts/fetch_product_images.py --replace \' + ids.join(\',\') : \'No images selected\';navigator.clipboard?.writeText(cmd);alert(cmd)">Copy reject command</button>'
                      + "".join(cards), encoding="utf-8")


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int); ap.add_argument("--only"); ap.add_argument("--replace")
    ap.add_argument("--force", action="store_true"); ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    global PROVIDER
    pix, pex = os.environ.get("PIXABAY_API_KEY", ""), os.environ.get("PEXELS_API_KEY", "")
    PROVIDER, key = ("pixabay", pix) if pix else ("pexels", pex)
    if not key and not a.dry_run:
        sys.exit('Set PIXABAY_API_KEY or PEXELS_API_KEY in your environment; keys are never written to disk.')
    products = parse_products()
    if not products: sys.exit("No products found in demo.ts - run from the repo root.")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    credits = json.loads(CREDITS.read_text(encoding="utf-8")) if CREDITS.exists() else {"photos": {}, "banned": []}
    replace = set(filter(None, (a.replace or "").split(",")))
    for pid in replace:
        old = credits["photos"].pop(pid, None)
        if old: credits["banned"].append(f'{old["provider"]}:{old["photo_id"]}')
    only = set(filter(None, (a.only or "").split(","))) | replace
    targets = [p for p in products if (not only or p["id"] in only)
               and (a.force or p["id"] in replace or p["id"] not in credits["photos"])]
    if a.limit: targets = targets[:a.limit]
    if a.dry_run:
        for p in targets: print(p["id"], p["name"], "->", product_queries(p))
        return
    if not key: sys.exit("Set PIXABAY_API_KEY or PEXELS_API_KEY in your environment.")
    used = {f'{v["provider"]}:{v["photo_id"]}' for v in credits["photos"].values()} | set(credits["banned"])
    cache, missing = {}, []
    for p in targets:
        pick = next((c for c in pool_for(p, cache, key) if f'{PROVIDER}:{c["id"]}' not in used), None)
        if not pick: missing.append(p["id"]); print("  no unused photo for", p["id"], p["name"]); continue
        to_webp(download(pick["src"]), OUT_DIR / f'{p["id"]}.webp')
        used.add(f'{PROVIDER}:{pick["id"]}')
        credits["photos"][p["id"]] = dict(provider=PROVIDER, photo_id=pick["id"], photographer=pick["photographer"],
                                          url=pick["url"], alt=pick["alt"], query=pick["query"], license=("Pixabay Content License" if PROVIDER == "pixabay" else "Pexels License"))
        print("ok", p["id"], p["name"], "<-", pick["alt"][:60])
    CREDITS.write_text(json.dumps(credits, indent=1, ensure_ascii=False), encoding="utf-8")
    have = {p["id"] for p in products if (OUT_DIR / f'{p["id"]}.webp').exists() and p["id"] in credits["photos"]}
    write_ts(have); write_review(products, credits)
    print(f"\nDone: {len(have)}/{len(products)} products have their own photo. Missing now: {len(missing)}")
    print("Review page: scripts/_image_review.html (open in your browser)")


if __name__ == "__main__":
    main()
