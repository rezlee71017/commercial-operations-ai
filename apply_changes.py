# apply_changes.py
from pathlib import Path

ROOT = Path(".")

def write(rel_path: str, content: str) -> None:
    p = ROOT / rel_path
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(content, encoding="utf-8", newline="\n")
    print(f"WROTE {rel_path}")

def patch(rel_path: str, old: str, new: str) -> None:
    p = ROOT / rel_path
    text = p.read_text(encoding="utf-8")
    if new in text:
        print(f"SKIP (already patched) {rel_path}")
        return
    if old not in text:
        raise RuntimeError(f"Pattern not found in {rel_path}:\n{old[:120]}")
    p.write_text(text.replace(old, new, 1), encoding="utf-8", newline="\n")
    print(f"PATCHED {rel_path}")

# 1. Batch 1: CHANGES.md:81 -> English
patch(
    "app/src/design/rezalee/CHANGES.md",
    "- **تست نشده:** full application build, browser rendering, interaction/E2E flow, unit-test suite, and backend integration.",
    "- **Not tested:** full application build, browser rendering, interaction/E2E flow, unit-test suite, and backend integration.",
)

# 2. Batch 1: ai-service/app/agent.py -> English-only system prompt + Persian-script guard (retry once, then fallback)
patch(
    "ai-service/app/agent.py",
    'import json\n',
    'import json\nimport re\n',
)

patch(
    "ai-service/app/agent.py",
    '"Reply in the customer\'s language. Keep answers short and concrete, and give prices in dollars from the tool results.",',
    '"Always reply in English only, regardless of the customer\'s input language. Never output Persian or Arabic script. Keep answers short and concrete, and give prices in dollars from the tool results.",',
)

patch(
    "ai-service/app/agent.py",
    'class ShoppingAgent:',
    '''_NON_ENGLISH_SCRIPT_RE = re.compile(r"[\\u0600-\\u06FF\\u0750-\\u077F\\uFB50-\\uFDFF\\uFE70-\\uFEFF]")
_ENGLISH_FALLBACK = "I can only reply in English. Please rephrase your request and I will help you find or compare items from our catalog."


def _contains_persian_script(text: str | None) -> bool:
    return bool(text and _NON_ENGLISH_SCRIPT_RE.search(text))


class ShoppingAgent:''',
)

patch(
    "ai-service/app/agent.py",
    '''        if not res.tool_calls:
            update.update(status="answered", answer=res.text or "I could not find an answer. Could you rephrase?")
        return update''',
    '''        if not res.tool_calls:
            answer_text = res.text or "I could not find an answer. Could you rephrase?"
            if _contains_persian_script(answer_text):
                retry_system = system + "\\nCRITICAL: Your previous reply contained non-English script. Reply in plain English only."
                try:
                    retry_res = await self.router.chat(ChatRequest(system=retry_system, messages=state["messages"], tools=[]))
                    candidate = retry_res.text or ""
                    answer_text = _ENGLISH_FALLBACK if (not candidate or _contains_persian_script(candidate)) else candidate
                    update["model_calls"] = state["model_calls"] + 2
                except ProviderError:
                    answer_text = _ENGLISH_FALLBACK
            update.update(status="answered", answer=answer_text)
        return update''',
)

# 3. Batch 1: pytest test for English-only output guard
write(
    "ai-service/tests/test_english_output_guard.py",
    '''from app.agent import ShoppingAgent, _ENGLISH_FALLBACK
from app.providers.router import ProviderRouter
from tests.conftest import FakeCatalog, ScriptedProvider, reply


def _make_agent(script):
    prov = ScriptedProvider(script)
    return ShoppingAgent(ProviderRouter([prov], max_retries=0), FakeCatalog()), prov


async def test_persian_input_receives_english_reply():
    agent, prov = _make_agent([reply("Here are matching items from our catalog in English.")])
    res = await agent.run("یه شارژر ارزون می‌خوام")
    assert res.status == "answered"
    assert "English only" in prov.requests[0].system
    assert res.answer == "Here are matching items from our catalog in English."


async def test_persian_output_retries_once_then_uses_english_reply():
    agent, prov = _make_agent([
        reply("این یک پاسخ فارسی است."),
        reply("The USB-C Charger 65W is $39.00."),
    ])
    res = await agent.run("charger")
    assert res.status == "answered"
    assert res.answer == "The USB-C Charger 65W is $39.00."
    assert len(prov.requests) == 2


async def test_persian_output_twice_falls_back_to_deterministic_english():
    agent, _ = _make_agent([
        reply("پاسخ اول فارسی"),
        reply("پاسخ دوم هنوز فارسی"),
    ])
    res = await agent.run("charger")
    assert res.status == "answered"
    assert res.answer == _ENGLISH_FALLBACK


async def test_normal_english_reply_is_unaffected():
    agent, prov = _make_agent([reply("The USB-C Charger 65W is $39.00.")])
    res = await agent.run("Show me a charger")
    assert res.status == "answered"
    assert res.answer == "The USB-C Charger 65W is $39.00."
    assert len(prov.requests) == 1
''',
)

# 4. Batch 1: Vitest guard test for UI/user-facing data files
write(
    "app/src/design/rezalee/data/english-only-guard.test.ts",
    '''import { describe, expect, it } from "vitest"
import fs from "node:fs"
import path from "node:path"

const PERSIAN_SCRIPT_RE = /[\\u0600-\\u06FF\\u0750-\\u077F\\uFB50-\\uFDFF\\uFE70-\\uFEFF]/
const ALLOW_LIST = new Set([
  "ai-service/app/context_policy.py",
  "ai-service/tests/test_context_policy.py",
  "app/src/design/rezalee/data/english-only-guard.test.ts",
])

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === ".venv") continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if (/\\.(ts|tsx|js|jsx|md)$/.test(entry.name)) out.push(full)
  }
  return out
}

describe("English-only UI and data guard", () => {
  it("contains no Persian/Arabic script in UI or user-facing data files", () => {
    const repoRoot = path.resolve(process.cwd(), "..")
    const scanDirs = [
      path.join(repoRoot, "app", "src", "design"),
      path.join(repoRoot, "app", "src", "app"),
      path.join(repoRoot, "app", "src", "components"),
      path.join(repoRoot, "app", "src", "data"),
    ]
    const hits: string[] = []
    for (const dir of scanDirs) {
      for (const file of walk(dir)) {
        const rel = path.relative(repoRoot, file).replace(/\\\\/g, "/")
        if (ALLOW_LIST.has(rel)) continue
        const lines = fs.readFileSync(file, "utf8").split(/\\r?\\n/)
        lines.forEach((line, idx) => {
          if (PERSIAN_SCRIPT_RE.test(line)) hits.push(`${rel}:${idx + 1}`)
        })
      }
    }
    expect(hits).toEqual([])
  })
})
''',
)
print("Done.")