#!/usr/bin/env python3
"""Add your own product pictures. Needs: pip install pillow
  python scripts/import_images.py --list          # ids and names still missing a picture
  python scripts/import_images.py "D:\\my-images"   # files named by id: a8.png, m3.jpg
"""
import json, sys
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "app/src/design/rezalee/data/image-manifest.json"
products = {p["id"]: p["name"] for p in json.loads((ROOT / "docs/image-prompts.json").read_text(encoding="utf-8"))}
have = json.loads(MANIFEST.read_text(encoding="utf-8"))

def match(folder: Path) -> None:
    """Ask Gemini which product each picture shows and rename the file to that id."""
    import base64, io, os, urllib.request
    env = dict(l.split("=", 1) for f in (ROOT / "app/.env.local", ROOT / "ai-service/.env") if f.exists()
               for l in f.read_text(encoding="utf-8").splitlines() if "=" in l and not l.startswith("#"))
    key = os.environ.get("GEMINI_API_KEY") or env.get("GEMINI_API_KEY", "").strip().strip('"')
    if not key:
        sys.exit("GEMINI_API_KEY not found")
    url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"
    free = {i: n for i, n in products.items() if i not in have}
    for file in sorted(folder.iterdir()):
        if file.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp"} or file.stem.lower() in products:
            continue
        buffer = io.BytesIO()
        image = Image.open(file).convert("RGB")
        image.thumbnail((768, 768))
        image.save(buffer, "JPEG")
        ask = "Which product does this photo show? Reply with only its id, or none.\n" + "\n".join(f"{i}: {n}" for i, n in free.items())
        body = {"contents": [{"parts": [{"text": ask}, {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(buffer.getvalue()).decode()}}]}]}
        request = urllib.request.Request(url, json.dumps(body).encode(), {"Content-Type": "application/json", "x-goog-api-key": key})
        pid = json.load(urllib.request.urlopen(request, timeout=60))["candidates"][0]["content"]["parts"][0]["text"].strip().lower()
        if pid in free:
            print(f"{file.name} -> {pid} ({free.pop(pid)})")
            file.rename(file.with_name(pid + file.suffix.lower()))
        else:
            print(f"{file.name}: no match")


if len(sys.argv) == 3 and sys.argv[1] == "--match":
    match(Path(sys.argv[2]))
    sys.exit()
if len(sys.argv) != 2:
    sys.exit(__doc__)
if sys.argv[1] == "--list":
    print("\n".join(f"{i}\t{n}" for i, n in products.items() if i not in have))
    sys.exit()
added, skipped = [], []
for file in sorted(Path(sys.argv[1]).iterdir()):
    pid = file.stem.lower()
    if pid not in products or file.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp"}:
        skipped.append(file.name)
        continue
    image = ImageOps.exif_transpose(Image.open(file)).convert("RGB")
    # Pad with the corner colour so no part of the product is cut off.
    ImageOps.pad(image, (800, 600), color=image.getpixel((0, 0))).save(ROOT / f"app/public/products/{pid}.webp", quality=85)
    added.append(pid)
MANIFEST.write_text(json.dumps(sorted(set(have) | set(added)), indent=2) + "\n", encoding="utf-8")
print(f"added {len(added)}: {' '.join(added)}")
if skipped:
    print("skipped (name is not a product id):", ", ".join(skipped))
