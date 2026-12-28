"""npm run usage: requests this project sent to each AI provider, per day (counted on this computer)."""
import json
from pathlib import Path

USAGE_PATH = Path(__file__).resolve().parent.parent / ".usage.json"


def main() -> None:
    if not USAGE_PATH.exists():
        print("No requests recorded yet. Use AI Mode or run npm run check:ai.")
        return
    for day, providers in sorted(json.loads(USAGE_PATH.read_text()).items())[-7:]:
        print(day)
        for name, row in sorted(providers.items()):
            failed = ", ".join(f"{k} {v}" for k, v in sorted(row.items()) if k != "ok")
            print(f"  {name:<12} ok {row.get('ok', 0):<5} {'failed: ' + failed if failed else ''}")


if __name__ == "__main__":
    main()
