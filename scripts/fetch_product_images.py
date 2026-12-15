#!/usr/bin/env python3
"""
Rezalee product image fetcher (Pexels or Pixabay).

Searches each catalog item with a product-specific query, never reuses a selected photo,
saves approved downloads as app/public/products/<id>.webp (4:3, 800x600), records
source and licence in _credits.json, regenerates data/productImages.ts and writes
an HTML review sheet with reject controls. Missing images keep their category illustration.

Setup (once):  pip install requests pillow
Set PIXABAY_API_KEY or PEXELS_API_KEY in your shell environment. Keys are never saved.
The default run processes every catalog product that lacks a reviewed local photo source.
Completed downloads are saved after each product, so interrupted runs resume safely.

PowerShell (choose one free provider key):
  $env:PEXELS_API_KEY = "YOUR_PEXELS_KEY"
  python scripts/fetch_product_images.py
or
  $env:PIXABAY_API_KEY = "YOUR_PIXABAY_KEY"
  python scripts/fetch_product_images.py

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

# Product-type vocabulary is used to reject obviously mismatched stock photos when
# provider metadata is available. Ambiguous/empty alt text remains review-required.
KIND_TERMS = {
    "phones": ("phone", "smartphone", "mobile phone"),
    "laptops": ("laptop", "notebook computer"),
    "tablets": ("tablet", "tablet computer"),
    "monitors": ("monitor", "computer display", "screen"),
    "headphones": ("headphone", "headphones", "over-ear", "headset"),
    "earbuds": ("earbud", "earbuds", "earphone", "wireless buds"),
    "speakers": ("speaker", "speakers", "soundbar"),
    "chargers": ("charger", "power adapter", "charging adapter"),
    "power banks": ("power bank", "portable charger"),
    "keyboards": ("keyboard", "keyboards"),
    "mechanical keyboard": ("keyboard", "mechanical keyboard"),
    "mice": ("computer mouse", "wireless mouse", "mouse"),
    "wireless mouse": ("computer mouse", "wireless mouse", "mouse"),
    "microphones": ("microphone", "microphones", "mic"),
    "webcams": ("webcam", "web camera"),
    "webcam 4k": ("webcam", "web camera"),
    "tripods": ("tripod", "camera tripod"),
    "smart cameras": ("security camera", "smart camera", "surveillance camera"),
    "dash cams": ("dash camera", "dash cam", "car camera"),
    "routers": ("router", "wifi router"),
    "portable routers": ("portable router", "wifi router"),
    "smartwatches": ("smartwatch", "smart watch", "watch"),
    "fitness bands": ("fitness tracker", "fitness band", "smart band"),
    "trackers": ("tracker", "tracking tag", "gps tracker"),
    "ssd": ("ssd", "solid state drive", "portable drive"),
    "portable ssd": ("ssd", "solid state drive", "portable drive"),
    "nas": ("nas", "network attached storage", "storage server"),
    "lighting": ("desk light", "studio light", "led light", "lighting"),
    "smart lighting": ("smart light", "smart bulb", "led light"),
    "stands": ("stand", "laptop stand", "desk stand"),
    "laptop stand": ("laptop stand", "computer stand"),
    "laptop sleeves": ("laptop sleeve", "laptop case"),
    "laptop sleeve": ("laptop sleeve", "laptop case"),
    "docks and hubs": ("usb hub", "docking station", "computer dock"),
    "usb-c hub": ("usb hub", "usb-c hub", "docking station"),
    "docking station": ("docking station", "computer dock"),
    "ethernet dock": ("ethernet adapter", "network dock", "usb dock"),
    "cables": ("cable", "usb cable", "charging cable"),
    "usb-c monitor cable": ("usb-c cable", "display cable", "monitor cable"),
    "adapters": ("adapter", "converter", "dongle"),
    "hubs": ("usb hub", "hub"),
    "extenders": ("wifi extender", "network extender"),
    "smart plugs": ("smart plug", "wifi plug"),
    "smart sensors": ("motion sensor", "door sensor", "smart sensor"),
    "travel adapters": ("travel adapter", "plug adapter"),
    "travel organizers": ("travel organizer", "packing organizer"),
    "phone mounts": ("phone mount", "car phone holder"),
    "mounts": ("mount", "phone mount", "monitor mount"),
    "monitor arm": ("monitor arm", "monitor mount"),
    "stabilizers": ("camera stabilizer", "gimbal", "phone gimbal"),
    "studio gear": ("studio equipment", "audio equipment", "camera equipment"),
    "rings": ("ring light", "smart ring"),
}


def parse_products():
    s = DEMO.read_text(encoding="utf-8")
    rows = re.findall(r'\{ id: "([a-z][a-z0-9]*)", name: "([^"]+)", brand: "([^"]+)", category: categories\[(\d+)\], kind: "([^"]+)"', s)
    categories = [
        "Audio & Sound", "Mobile & Power", "Computing & Workspace", "Smart Home & Security",
        "Automotive Gadgets", "Travel & Portable Tech", "Creator & Photography", "Wearables",
        "Networking & Storage", "Phones", "Tablets", "Laptops",
    ]
    return [dict(id=i, name=n, brand=b, category=categories[int(c)], kind=k) for i, n, b, c, k in rows]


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
    if w < 320 or h < 240:
        raise ValueError(f"Image is too small to use as a product photo: {w}x{h}")
    tw, th = (w, int(w * 3 / 4)) if w * 3 <= h * 4 else (int(h * 4 / 3), h)
    left, top = (w - tw) // 2, (h - th) // 2
    im = im.crop((left, top, left + tw, top + th)).resize((800, 600), Image.LANCZOS)
    im.save(path, "WEBP", quality=82, method=6)


def product_queries(product):
    name = product["name"]
    kind = product["kind"]
    category = product.get("category", "technology")
    # First query is unique per catalog row; the second broadens recall without using a generic icon.
    return [
        f"{name} {kind} {category} isolated product photography neutral background no logo",
        f"{kind} {category} professional studio product photo single item",
        f"{kind} isolated technology product photo clean neutral background",
    ]


def candidate_relevant(product, candidate):
    description = (candidate.get("alt") or "").lower()
    if not description:
        return True  # Keep for manual contact-sheet review; metadata is insufficient to classify.
    normalized_kind = product.get("kind", "").lower()
    terms = KIND_TERMS.get(normalized_kind, tuple(re.findall(r"[a-z]+", normalized_kind)))
    matches = lambda term: re.search(r"\b" + re.escape(term) + r"\b", description) is not None
    if terms and not any(matches(term) for term in terms):
        return False
    category = product.get("category", "").lower()
    category_terms = {
        "audio & sound": ("audio", "headphone", "earbud", "speaker", "sound", "microphone"),
        "mobile & power": ("phone", "smartphone", "mobile phone", "mobile", "charger", "power bank", "cable"),
        "computing & workspace": ("computer", "laptop", "monitor", "keyboard", "mouse", "desk", "usb", "webcam", "camera", "adapter", "charger"),
        "smart home & security": ("camera", "sensor", "smart home", "security", "plug", "light"),
        "automotive gadgets": ("car", "automotive", "dash", "vehicle"),
        "travel & portable tech": ("travel", "portable", "adapter", "organizer"),
        "creator & photography": ("camera", "photo", "tripod", "studio", "microphone", "light", "webcam"),
        "wearables": ("watch", "wearable", "tracker", "fitness", "ring"),
        "networking & storage": ("router", "network", "storage", "ssd", "nas", "ethernet", "portable"),
        "phones": ("phone", "smartphone", "mobile"),
        "tablets": ("tablet", "ipad"),
        "laptops": ("laptop", "notebook", "computer"),
    }.get(category, ())
    return not category_terms or any(matches(term) for term in category_terms)


def pool_for(product, cache, key):
    cache_key = product["id"]
    if cache_key in cache: return cache[cache_key]
    seen, out = set(), []
    qs = product_queries(product)
    for q in qs:
        for c in search(key, q):
            if c["id"] in seen or BAD_ALT.search(c["alt"]) or BRANDS.search(c["alt"]): continue
            if not candidate_relevant(product, c): continue
            seen.add(c["id"])
            kind_terms = KIND_TERMS.get(product["kind"].lower(), tuple(re.findall(r"[a-z]+", product["kind"].lower())))
            tokens = set(re.findall(r"[a-z]+", " ".join(qs).lower()))
            c["score"] = sum(3 for term in kind_terms if re.search(r"\b" + re.escape(term) + r"\b", c["alt"].lower())) + sum(1 for t in tokens if re.search(r"\b" + re.escape(t) + r"\b", c["alt"].lower()))
            c["needs_manual_review"] = not bool(c["alt"].strip())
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
        "}\n\n"
        "const fallbackByCategory: Record<string, string> = {\n"
        '  "Audio & Sound": "/products/fallback/audio-sound.svg",\n'
        '  "Mobile & Power": "/products/fallback/mobile-power.svg",\n'
        '  "Computing & Workspace": "/products/fallback/computing-workspace.svg",\n'
        '  "Smart Home & Security": "/products/fallback/smart-home.svg",\n'
        '  "Automotive Gadgets": "/products/fallback/automotive.svg",\n'
        '  "Travel & Portable Tech": "/products/fallback/travel.svg",\n'
        '  "Creator & Photography": "/products/fallback/creator.svg",\n'
        '  "Wearables": "/products/fallback/wearables.svg",\n'
        '  "Networking & Storage": "/products/fallback/networking.svg",\n'
        '  Phones: "/products/fallback/phones.svg", Tablets: "/products/fallback/tablets.svg", Laptops: "/products/fallback/laptops.svg",\n'
        "}\n\n"
        "export function productFallback(category: string): string {\n"
        '  return fallbackByCategory[category] ?? "/products/fallback/computing-workspace.svg"\n'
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


def persist_progress(credits, products):
    temp = CREDITS.with_suffix(".json.tmp")
    temp.write_text(json.dumps(credits, indent=1, ensure_ascii=False), encoding="utf-8")
    temp.replace(CREDITS)
    have = {p["id"] for p in products if (OUT_DIR / f'{p["id"]}.webp').exists()}
    write_ts(have)
    write_review(products, credits)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int); ap.add_argument("--only"); ap.add_argument("--replace")
    ap.add_argument("--force", action="store_true"); ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--provider", choices=["auto", "pexels", "pixabay"], default="auto")
    a = ap.parse_args(argv)
    global PROVIDER
    pix, pex = os.environ.get("PIXABAY_API_KEY", ""), os.environ.get("PEXELS_API_KEY", "")
    if a.provider == "pixabay": PROVIDER, key = "pixabay", pix
    elif a.provider == "pexels": PROVIDER, key = "pexels", pex
    else: PROVIDER, key = ("pixabay", pix) if pix else ("pexels", pex)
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
               and (a.force or p["id"] in replace or p["id"] not in credits["photos"] or not (OUT_DIR / f'{p["id"]}.webp').exists())]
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
        target = OUT_DIR / f'{p["id"]}.webp'
        to_webp(download(pick["src"]), target)
        used.add(f'{PROVIDER}:{pick["id"]}')
        credits["photos"][p["id"]] = dict(provider=PROVIDER, photo_id=pick["id"], photographer=pick["photographer"],
                                          url=pick["url"], alt=pick["alt"], query=pick["query"], license=("Pixabay Content License" if PROVIDER == "pixabay" else "Pexels License"))
        persist_progress(credits, products)
        print("ok", p["id"], p["name"], "<-", pick["alt"][:60])
    persist_progress(credits, products)
    have = {p["id"] for p in products if (OUT_DIR / f'{p["id"]}.webp').exists()}
    missing_files = [p["id"] for p in products if not (OUT_DIR / f'{p["id"]}.webp').exists()]
    print(f"\nDone: {len(have)}/{len(products)} products have a local photo. Missing local files: {len(missing_files)}; no unique source found this run: {len(missing)}")
    print("Review page: scripts/_image_review.html (open in your browser)")
    if missing:
        print("Run the same command again later; completed photos are saved and skipped automatically.")


if __name__ == "__main__":
    main()
