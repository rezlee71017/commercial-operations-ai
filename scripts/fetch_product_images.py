#!/usr/bin/env python3
"""
Rezalee product image fetcher (Pexels, free).

Gives every catalog product its OWN photo (no photo is ever used twice),
saves it as app/public/products/<id>.webp (4:3, 800x600), records the
photographer in _credits.json, regenerates data/productImages.ts and writes
a review page you can open in the browser.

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

QUERIES = {
    "Headphones": ["over-ear headphones", "wireless headphones"],
    "Earbuds": ["wireless earbuds case", "earbuds"],
    "Speakers": ["bluetooth speaker", "desktop speakers"],
    "Chargers": ["usb charger adapter", "phone charger plug"],
    "Power banks": ["power bank", "portable battery charger"],
    "Cables": ["usb cable", "charging cable"],
    "Keyboards": ["mechanical keyboard", "computer keyboard desk"],
    "Mice": ["computer mouse", "wireless mouse desk"],
    "Docks and hubs": ["usb hub", "laptop docking station"],
    "Laptops": ["laptop on desk", "laptop computer open"],
    "Laptop sleeves": ["laptop sleeve case", "laptop bag"],
    "Stands": ["laptop stand desk", "monitor arm desk"],
    "Webcams": ["webcam", "computer webcam desk"],
    "Smart cameras": ["security camera", "home surveillance camera"],
    "Smart sensors": ["smart home sensor", "door sensor"],
    "Smart plugs": ["smart plug", "wall outlet plug"],
    "Smart lighting": ["smart light bulb", "led light bulb"],
    "Dash cams": ["dash cam", "car camera windshield"],
    "Phone mounts": ["phone car mount", "smartphone holder car"],
    "OBD tools": ["car diagnostic tool", "obd scanner"],
    "Car care": ["car vacuum cleaner", "tire inflator"],
    "Car organizers": ["car seat organizer", "car interior organizer"],
    "Travel adapters": ["travel power adapter", "universal plug adapter"],
    "Portable routers": ["portable wifi router", "mobile hotspot device"],
    "Travel organizers": ["packing cubes", "travel organizer bag"],
    "Travel comfort": ["travel neck pillow", "earplugs"],
    "Storage": ["portable ssd", "sd memory card"],
    "Travel tools": ["luggage scale", "sim card"],
    "Monitors": ["portable monitor", "computer monitor"],
    "Microphones": ["usb microphone", "lavalier microphone"],
    "Lighting": ["ring light", "led video light"],
    "Tripods": ["camera tripod", "mini tripod"],
    "Mounts": ["action camera mount", "camera accessories"],
    "Stabilizers": ["camera gimbal", "smartphone gimbal"],
    "Studio gear": ["photography backdrop stand", "photo studio equipment"],
    "Fitness bands": ["fitness tracker band", "fitness tracker wrist"],
    "Smartwatches": ["smartwatch", "smart watch wrist"],
    "Rings": ["smart ring", "ring jewelry"],
    "Trackers": ["gps tracker", "tracker device"],
    "Routers": ["wifi router", "mesh wifi"],
    "NAS": ["network storage server", "nas hard drive"],
    "Hubs": ["usb hub ports", "usb hub"],
    "Adapters": ["ethernet adapter", "network cable"],
    "Extenders": ["wifi extender", "wireless network device"],
}

# Photos whose description mentions people or real brands are skipped
# (keeps the catalog free of visible logos and of faces).
BAD_ALT = re.compile(r"\b(man|men|woman|women|person|people|girl|boy|child|kid|kids|couple|lady|guy|model|selfie|portrait)\b", re.I)
BRANDS = re.compile(r"\b(apple|iphone|ipad|macbook|airpods|samsung|galaxy|sony|bose|beats|google|pixel|nintendo|playstation|xbox|gopro|canon|nikon|dell|hp|lenovo|asus|acer|logitech|razer|jbl|amazon|alexa|echo|nest|dyson|huawei|xiaomi|garmin|fitbit|tesla|bmw|mercedes|audi|toyota|ford|lego|nike|adidas|logo)\b", re.I)


def parse_products():
    s = DEMO.read_text(encoding="utf-8")
    rows = re.findall(r'\{ id: "([a-z]\d+)", name: "([^"]+)", brand: "([^"]+)", category: categories\[\d+\], kind: "([^"]+)"', s)
    return [dict(id=i, name=n, brand=b, kind=k) for i, n, b, k in rows]


def _get(url, **kw):
    for attempt in range(3):
        r = requests.get(url, timeout=30, **kw)
        if r.status_code == 429:
            time.sleep(10 * (attempt + 1)); continue
        r.raise_for_status()
        return r.json()
    raise RuntimeError("Rate limit reached; try again in a few minutes")


def search(key, query):
    if PROVIDER == "pixabay":
        data = _get(PIXABAY_API, params={"key": key, "q": query, "image_type": "photo", "orientation": "horizontal",
                                         "per_page": 50, "safesearch": "true"})
        return [dict(id=p["id"], alt=p.get("tags", ""), photographer=p.get("user", ""),
                     url=p.get("pageURL", ""), src=p["largeImageURL"]) for p in data.get("hits", [])]
    data = _get(PEXELS_API, headers={"Authorization": key},
                params={"query": query, "per_page": 40, "orientation": "landscape"})
    return [dict(id=p["id"], alt=p.get("alt") or "", photographer=p.get("photographer", ""),
                 url=p.get("url", ""), src=p["src"]["large"]) for p in data.get("photos", [])]


def download(url):
    r = requests.get(url, timeout=60); r.raise_for_status(); return r.content


def to_webp(data, path):
    im = Image.open(io.BytesIO(data)).convert("RGB")
    w, h = im.size
    tw, th = (w, int(w * 3 / 4)) if w * 3 <= h * 4 else (int(h * 4 / 3), h)
    left, top = (w - tw) // 2, (h - th) // 2
    im = im.crop((left, top, left + tw, top + th)).resize((800, 600), Image.LANCZOS)
    im.save(path, "WEBP", quality=82, method=6)


def pool_for(kind, cache, key):
    if kind in cache: return cache[kind]
    seen, out = set(), []
    qs = QUERIES.get(kind, [kind.lower()])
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
    cache[kind] = out
    return out


def write_ts(ids):
    body = ",\n  ".join(f'"{i}"' for i in sorted(ids))
    TS_OUT.write_text(
        "// Generated by scripts/fetch_product_images.py - do not edit by hand.\n"
        "// Products listed here have their own photo in app/public/products/<id>.webp;\n"
        "// all other products keep their previous image URL.\n"
        f"const available = new Set<string>([\n  {body},\n])\n\n"
        "export function productImage(productId: string): string | undefined {\n"
        "  return available.has(productId) ? `/products/${productId}.webp` : undefined\n"
        "}\n", encoding="utf-8")


def write_review(products, credits):
    cards = []
    for p in products:
        c = credits["photos"].get(p["id"])
        img = f'<img src="../app/public/products/{p["id"]}.webp" width="260">' if c else '<div class="miss">NO PHOTO YET</div>'
        who = f'{html.escape(c["photographer"])} · {c["provider"]} #{c["photo_id"]}' if c else ""
        cards.append(f'<div class="c">{img}<b>{p["id"]}</b> {html.escape(p["name"])}<br><small>{html.escape(p["kind"])} · {who}</small></div>')
    REVIEW.write_text('<meta charset="utf-8"><style>body{font:14px sans-serif;display:flex;flex-wrap:wrap;gap:12px;padding:16px}'
                      '.c{width:260px}.miss{height:195px;background:#eee;display:grid;place-items:center;color:#b00}</style>'
                      + "".join(cards), encoding="utf-8")


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int); ap.add_argument("--only"); ap.add_argument("--replace")
    ap.add_argument("--force", action="store_true"); ap.add_argument("--new-key", action="store_true"); ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    global PROVIDER
    pix, pex = os.environ.get("PIXABAY_API_KEY", ""), os.environ.get("PEXELS_API_KEY", "")
    PROVIDER, key = ("pixabay", pix) if pix else ("pexels", pex)
    if not key and not a.dry_run:
        keyfile = Path.home() / ".rezlee_pixabay_key"
        if a.new_key and keyfile.exists(): keyfile.unlink()
        if keyfile.exists():
            key = keyfile.read_text(encoding="utf-8").strip()
        else:
            key = input("Paste your Pixabay API key here, then press Enter: ").strip().strip('"').strip("'")
            if not key: sys.exit("No key entered.")
            keyfile.write_text(key, encoding="utf-8")
            print("Key saved to", keyfile, "(outside the repo) - you will not be asked again.")
        PROVIDER = "pixabay"
    products = parse_products()
    if not products: sys.exit("No products found in demo.ts - run from the repo root.")
    unknown = {p["kind"] for p in products} - set(QUERIES)
    if unknown: print("Note: no custom query for kinds:", ", ".join(sorted(unknown)))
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
        for p in targets: print(p["id"], p["name"], "->", QUERIES.get(p["kind"]))
        return
    if not key: sys.exit('Set a key first, e.g.  $env:PIXABAY_API_KEY="your-key"  (or PEXELS_API_KEY)')
    used = {f'{v["provider"]}:{v["photo_id"]}' for v in credits["photos"].values()} | set(credits["banned"])
    cache, missing = {}, []
    for p in targets:
        pick = next((c for c in pool_for(p["kind"], cache, key) if f'{PROVIDER}:{c["id"]}' not in used), None)
        if not pick: missing.append(p["id"]); print("  no unused photo for", p["id"], p["name"]); continue
        to_webp(download(pick["src"]), OUT_DIR / f'{p["id"]}.webp')
        used.add(f'{PROVIDER}:{pick["id"]}')
        credits["photos"][p["id"]] = dict(provider=PROVIDER, photo_id=pick["id"], photographer=pick["photographer"],
                                          url=pick["url"], alt=pick["alt"], query=pick["query"])
        print("ok", p["id"], p["name"], "<-", pick["alt"][:60])
    CREDITS.write_text(json.dumps(credits, indent=1, ensure_ascii=False), encoding="utf-8")
    have = {p["id"] for p in products if (OUT_DIR / f'{p["id"]}.webp').exists() and p["id"] in credits["photos"]}
    write_ts(have); write_review(products, credits)
    print(f"\nDone: {len(have)}/{len(products)} products have their own photo. Missing now: {len(missing)}")
    print("Review page: scripts/_image_review.html (open in your browser)")


if __name__ == "__main__":
    main()
