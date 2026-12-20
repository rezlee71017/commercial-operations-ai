#!/usr/bin/env python3
"""Import approved product images into the Rezalee repo in one go.

Two steps, so you can approve first and pack once:
  1) python scripts/r6/import_ai_images.py --folder "D:\\images\\approved" --review
     -> writes review.html (open it, check every picture, delete the bad files, regenerate the bad ones)
  2) python scripts/r6/import_ai_images.py --folder "D:\\images\\approved"
     -> converts to webp, copies into app/public/products/<id>.webp, updates productImages.ts and _credits.json

File names must start with the product id, e.g. m12.png or m12_v2.jpg (see docs/IMAGE_PROMPTS.md).
Needs Pillow:  pip install pillow
Nothing outside app/public/products, app/src/design/rezalee/data/productImages.ts is changed.
"""
import argparse
import html
import json
import re
import subprocess
import sys
from pathlib import Path

try:
    from PIL import Image
except ImportError:  # pragma: no cover
    sys.exit("Pillow is missing. Run:  pip install pillow")

EXT = {".png", ".jpg", ".jpeg", ".webp"}
SIZE = 1024          # final square size (never upscaled)
MIN_SIDE = 512       # smaller than this looks blurry in the store
QUALITY = 84


def repo_root() -> Path:
    out = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True)
    if out.returncode != 0:
        sys.exit("Run this inside the repo.")
    return Path(out.stdout.strip())


def load_catalog(root: Path) -> dict[str, dict]:
    text = (root / "app/src/data/rezlee-catalog.ts").read_text(encoding="utf-8")
    products: dict[str, dict] = {}
    for m in re.finditer(r'"id":\s*"([^"]+)",\s*"name":\s*"([^"]+)",\s*"brand":\s*"([^"]+)",\s*"category":\s*"([^"]+)"', text):
        products[m.group(1)] = {"name": m.group(2), "brand": m.group(3), "category": m.group(4)}
    if len(products) < 50:
        sys.exit(f"Could not read the catalog (found {len(products)} products).")
    return products


def product_id_of(path: Path, known: dict) -> str | None:
    stem = path.stem.lower()
    for candidate in (stem, re.split(r"[_\- ]", stem)[0]):
        if candidate in known:
            return candidate
    return None


def scan(folder: Path, known: dict):
    good, skipped = {}, []
    for f in sorted(folder.iterdir()):
        if f.suffix.lower() not in EXT or not f.is_file():
            continue
        pid = product_id_of(f, known)
        if pid is None:
            skipped.append((f.name, "name does not start with a known product id"))
        elif pid in good:
            skipped.append((f.name, f"duplicate for {pid} (already using {good[pid].name})"))
        else:
            good[pid] = f
    return good, skipped


def to_square(img: Image.Image) -> tuple[Image.Image, str]:
    note = ""
    w, h = img.size
    if abs(w - h) / max(w, h) > 0.03:
        side = min(w, h)
        img = img.crop(((w - side) // 2, (h - side) // 2, (w - side) // 2 + side, (h - side) // 2 + side))
        note = f"cropped to square from {w}x{h}"
    if img.size[0] > SIZE:
        img = img.resize((SIZE, SIZE), Image.LANCZOS)
    return img, note


def write_review(folder: Path, good: dict, skipped: list, known: dict, out: Path) -> None:
    cards = []
    for pid, f in good.items():
        p = known[pid]
        with Image.open(f) as im:
            dim = f"{im.size[0]}x{im.size[1]}"
        warn = " <b style='color:#c0392b'>small</b>" if min(Image.open(f).size) < MIN_SIDE else ""
        cards.append(
            f"<figure><img src='{f.resolve().as_uri()}' width='240' height='240' style='object-fit:cover'>"
            f"<figcaption><b>{html.escape(pid)}</b> {html.escape(p['name'])}<br>{html.escape(p['category'])} · {dim}{warn}<br>"
            f"<small>{html.escape(f.name)}</small></figcaption></figure>"
        )
    bad = "".join(f"<li>{html.escape(n)}: {html.escape(why)}</li>" for n, why in skipped)
    page = (
        "<meta charset='utf-8'><title>Rezalee image review</title>"
        "<style>body{font-family:sans-serif;background:#faf6ee;margin:16px}figure{display:inline-block;margin:8px;width:240px;vertical-align:top}"
        "figcaption{font-size:12px;margin-top:4px}</style>"
        f"<h2>{len(good)} images ready to import</h2>"
        "<p>Delete the files you do not like from the folder and run --review again. When all are good, run without --review.</p>"
        + "".join(cards) + (f"<h3>Skipped</h3><ul>{bad}</ul>" if bad else "")
    )
    out.write_text(page, encoding="utf-8")


def update_available(root: Path, ids: set[str]) -> None:
    ts = root / "app/src/design/rezalee/data/productImages.ts"
    text = ts.read_text(encoding="utf-8")
    pattern = re.compile(r"const available = new Set<string>\(\[.*?\]\)", re.S)
    if not pattern.search(text):
        sys.exit("productImages.ts has a different layout than expected; the images were copied but the list was NOT updated. Tell Claude.")
    body = "const available = new Set<string>([\n" + "".join(f'  "{i}",\n' for i in sorted(ids)) + "])"
    text = pattern.sub(lambda _m: body, text, count=1)
    text = text.replace("// Generated by scripts/fetch_product_images.py - do not edit by hand.", "// Generated by scripts/fetch_product_images.py and scripts/r6/import_ai_images.py - do not edit by hand.")
    ts.write_text(text, encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--folder", required=True, help="folder with the approved images")
    ap.add_argument("--review", action="store_true", help="only build review.html, change nothing in the repo")
    args = ap.parse_args()

    root = repo_root()
    folder = Path(args.folder)
    if not folder.is_dir():
        sys.exit(f"Folder not found: {folder}")
    known = load_catalog(root)
    good, skipped = scan(folder, known)
    print(f"{len(good)} usable image(s), {len(skipped)} skipped")
    for name, why in skipped:
        print(f"  skipped {name}: {why}")

    if args.review:
        out = folder / "review.html"
        write_review(folder, good, skipped, known, out)
        print(f"Open this file in your browser: {out}")
        return
    if not good:
        sys.exit("Nothing to import.")

    products_dir = root / "app/public/products"
    products_dir.mkdir(parents=True, exist_ok=True)
    credits_path = products_dir / "_credits.json"
    credits = json.loads(credits_path.read_text(encoding="utf-8")) if credits_path.exists() else {"photos": {}}
    credits.setdefault("photos", {})

    done, rejected = [], []
    for pid, f in good.items():
        with Image.open(f) as raw:
            img = raw.convert("RGB")
        if min(img.size) < MIN_SIDE:
            rejected.append((pid, f"too small ({img.size[0]}x{img.size[1]}, need at least {MIN_SIDE})"))
            continue
        img, note = to_square(img)
        img.save(products_dir / f"{pid}.webp", "WEBP", quality=QUALITY, method=6)
        credits["photos"][pid] = {
            "provider": "gemini-ai-generated",
            "query": known[pid]["name"],
            "license": "AI-generated for this demo; not a photo of a real product",
        }
        done.append((pid, note))

    credits_path.write_text(json.dumps(credits, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    on_disk = {p.stem for p in products_dir.glob("*.webp") if p.stem in known}
    update_available(root, on_disk)

    for pid, note in done:
        print(f"  ok {pid}{'  (' + note + ')' if note else ''}")
    for pid, why in rejected:
        print(f"  REJECTED {pid}: {why}")
    print(f"\nImported {len(done)}. Products with their own image now: {len(on_disk)} of {len(known)}.")
    print("Next: cd app; npm run check:images; npm test; then git add -A; git commit; git push")


if __name__ == "__main__":
    main()
