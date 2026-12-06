#!/usr/bin/env python3
"""Batch D UI patch: removes the 'Illustrative image' label default and switches the
logo to /brand/rezalee.png (bigger). Safe: checks every text exists exactly once,
keeps line endings, changes nothing if a check fails. Run from the repo root."""
from pathlib import Path
import sys
f = Path("app/src/design/rezalee/components/shared/UI.tsx")
data = f.read_bytes().decode("utf-8")
edits = [
    ("illustrative = true", "illustrative = false"),
    ('src="/brand/rezalee.svg"', 'src="/brand/rezalee.png"'),
    ('className="h-10 w-auto max-w-[190px] object-contain"', 'className="h-12 w-auto max-w-[220px] object-contain"'),
    ("rounded-xl bg-[#023530] p-1.5", "rounded-xl bg-[#023530] px-3 py-1.5"),
]
for old, new in edits:
    if data.count(old) != 1:
        sys.exit(f"STOP - expected exactly one match of: {old}  (found {data.count(old)}). Nothing was changed.")
for old, new in edits:
    data = data.replace(old, new)
f.write_bytes(data.encode("utf-8"))
print("UI.tsx patched OK:", len(edits), "edits")
