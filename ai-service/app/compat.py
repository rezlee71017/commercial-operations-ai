"""Port of app/src/design/rezalee/data/compatibility.ts, so the agent and the website give the same answer.
tests/test_parity.py compares every catalog pair with the website's result."""
import json
import re
from pathlib import Path
from typing import Any

RULES: dict[str, Any] = json.loads((Path(__file__).parent / "data" / "store_rules.json").read_text(encoding="utf-8"))
HOSTS = ("laptop", "phone", "tablet")


def slot_of(p: dict[str, Any]) -> str:
    kind = str(p.get("kind") or p.get("category") or "")
    return RULES["kindSlots"].get(kind, kind)


def _specs(p: dict[str, Any]) -> dict[str, Any]:
    specs = p.get("specs")
    return specs if isinstance(specs, dict) else {}


def _spec_text(p: dict[str, Any]) -> str:
    return "; ".join(f"{k}: {v}" for k, v in _specs(p).items())


def _has(pattern: str, text: str) -> bool:
    return re.search(pattern, text, re.I | re.A) is not None


def _ecosystems(p: dict[str, Any]) -> list[str]:
    parts = (x.strip() for x in str(_specs(p).get("Ecosystem", "")).split("·"))
    return [x for x in parts if x and not _has(r"^no smart", x)]


def _mains_watts(p: dict[str, Any]) -> int:
    found = re.search(r"(\d+)\s*W", str(_specs(p).get("Power", "")), re.A)
    return int(found.group(1)) if found else 0


def _watts(p: dict[str, Any]) -> int:
    return max([0, *(int(x) for x in re.findall(r"(\d+)\s*W\b", _spec_text(p), re.A))])


def _fit(state: str, reason: str) -> dict[str, str]:
    return {"state": state, "reason": reason}


def _home_fit(a: dict[str, Any], b: dict[str, Any]) -> dict[str, str] | None:
    hub = a if slot_of(a) == "smart-hub" else b if slot_of(b) == "smart-hub" else None
    if hub is not None:
        device = b if hub is a else a
        if not _specs(device).get("Ecosystem"):
            return None
        shared = [x for x in _ecosystems(device) if x in _ecosystems(hub)]
        if shared:
            return _fit("works", f"Both support {' and '.join(shared)}.")
        return _fit("no", f"{device['name']} shares no smart-home ecosystem with {hub['name']}.")
    x, y = _mains_watts(a), _mains_watts(b)
    if x >= 800 and y >= 800 and x + y > 2990:
        return _fit("condition", f"they are on separate circuits or not run together ({x + y} W combined).")
    return None


def _host_fit(item: dict[str, Any], host: dict[str, Any]) -> dict[str, str] | None:
    s, h, text = slot_of(item), slot_of(host), _spec_text(item)
    name, host_name = item["name"], host["name"]
    if s in ("charger", "laptop-charger", "power-bank"):
        output = _watts(item)
        if not output:
            return _fit("unknown", f"{name} has no recorded power output.")
        if h == "laptop":
            if output >= 45:
                return _fit("condition", f"your laptop charges over USB-C ({output} W is enough for most).")
            return _fit("no", f"{output} W is too little to charge a laptop properly.")
        return _fit("condition", f"you have a USB-C cable that fits {host_name}.")
    if s == "monitor":
        if h == "phone":
            return _fit("condition", "the phone supports video output over USB-C.")
        return _fit("condition", f"{host_name} has an HDMI, DisplayPort or USB-C video output that matches the monitor.")
    if s in ("monitor-arm", "dash-cam", "phone-mount"):
        return None
    if s in ("dock", "monitor-cable"):
        video = " with video output" if _has(r"video|hdmi|display", text) else ""
        return _fit("condition", f"{host_name} has a USB-C port{video}.")
    if _has(r"bluetooth", text):
        return _fit("works", f"{name} pairs with {host_name} over Bluetooth.")
    if _has(r"2\.4 ?ghz|usb receiver", text):
        return _fit("condition", f"{host_name} has a port for the USB receiver.")
    if _has(r"usb-c", text):
        return _fit("condition", f"{host_name} has a free USB-C port.")
    if _has(r"\busb\b|usb-a", text):
        return _fit("condition", f"{host_name} has a USB port or you add a hub.")
    if _has(r"3\.5 ?mm", text):
        return _fit("condition", f"{host_name} has a headphone jack or an adapter.")
    if s in ("laptop-sleeve", "laptop-stand"):
        return _fit("condition", "the size matches your laptop.") if h == "laptop" else None
    return None


def check_fit(a: dict[str, Any], b: dict[str, Any]) -> dict[str, str]:
    """state is works | condition | no | independent | unknown."""
    if b["id"] in (a.get("compatibleWith") or []) or a["id"] in (b.get("compatibleWith") or []):
        return _fit("works", "The catalog records this pairing as confirmed.")
    x, y = slot_of(a), slot_of(b)
    if x == y:
        return _fit("independent", "Two products of the same type: you normally need only one.")
    home = _home_fit(a, b)
    if home:
        return home
    if x in HOSTS and y in HOSTS:
        return _fit("independent", "Both are devices of their own and work separately.")
    pair = _host_fit(a, b) if y in HOSTS else _host_fit(b, a) if x in HOSTS else None
    if pair:
        return pair

    def has(slot: str) -> tuple[dict[str, Any], dict[str, Any]] | None:
        return (a, b) if x == slot else (b, a) if y == slot else None

    arm = has("monitor-arm")
    if arm and slot_of(arm[1]) == "monitor":
        return _fit("condition", "the monitor has VESA 75 or 100 mounting holes.")
    tripod = has("tripod")
    if tripod and slot_of(tripod[1]) == "webcam":
        if _has(r"tripod thread", _spec_text(tripod[1])):
            return _fit("works", "The webcam has a tripod thread.")
        return _fit("no", "This webcam only clips on; it has no tripod thread.")
    cable = has("monitor-cable")
    if cable and slot_of(cable[1]) == "monitor":
        return _fit("condition", "the monitor accepts video over USB-C.")
    dock = has("dock")
    if dock and slot_of(dock[1]) in ("monitor", "keyboard", "mouse", "storage", "microphone", "webcam"):
        return _fit("condition", "the dock has the port this item plugs into.")
    return _fit("independent", "They do not connect to each other; each works with your computer or on its own.")
