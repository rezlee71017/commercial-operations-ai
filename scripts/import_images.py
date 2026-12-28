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
