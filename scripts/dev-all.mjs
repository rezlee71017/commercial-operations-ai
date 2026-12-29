// One command for the whole system: the website and, when Python is available, the AI service.
//   npm run dev:all
import { spawn, spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const service = path.join(root, "ai-service")
const windows = process.platform === "win32"
const venvPython = path.join(service, ".venv", windows ? "Scripts/python.exe" : "bin/python")
const run = (cmd, args, options = {}) => spawnSync(cmd, args, { stdio: "inherit", ...options }).status === 0
const quiet = (cmd, args, options = {}) => spawnSync(cmd, args, { stdio: "ignore", ...options }).status === 0

function preparePython() {
  if (!existsSync(venvPython)) {
    const found = (windows ? [["py", ["-3"]], ["python", []]] : [["python3", []], ["python", []]])
      .find(([cmd, pre]) => quiet(cmd, [...pre, "-c", "import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)"]))
    if (!found) return "Python 3.11 or newer was not found"
    console.log("[ai] creating ai-service/.venv (first run only)")
    if (!run(found[0], [...found[1], "-m", "venv", path.join(service, ".venv")])) return "could not create the virtual environment"
  }
  if (!quiet(venvPython, ["-c", "import fastapi, uvicorn, langgraph, sklearn, pandas, app.main"], { cwd: service })) {
    console.log("[ai] installing Python packages (first run takes a few minutes)")
    if (!run(venvPython, ["-m", "pip", "install", "--prefer-binary", "-e", "."], { cwd: service })) return "package installation failed"
  }
  return ""
}

// The website starts first, so you never wait for Python to see the store.
const env = { ...process.env, NEXT_API_URL: "http://127.0.0.1:3000", AI_SERVICE_URL: "http://127.0.0.1:8000" }
// Run Next with Node directly: going through npm needs a shell on Windows (Node warning DEP0190).
const app = path.join(root, "app")
const next = path.join(app, "node_modules", "next", "dist", "bin", "next")
if (!existsSync(next)) { console.error("Run npm run install:app first."); process.exit(1) }
const web = spawn(process.execPath, [next, "dev", "-p", "3000"], { cwd: app, env, stdio: "inherit" })
const children = [web]

// Opens the store in the default browser once the website answers. Set NO_OPEN=1 to skip.
async function openWhenReady(url) {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      await fetch(url, { signal: AbortSignal.timeout(60000) })
      const [cmd, args] = windows ? ["cmd", ["/c", "start", "", url]] : [process.platform === "darwin" ? "open" : "xdg-open", [url]]
      spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref()
      return console.log(`\n[web] the store is open at ${url}\n`)
    } catch { await new Promise(resolve => setTimeout(resolve, 1000)) }
  }
  console.log(`\n[web] open ${url} in your browser\n`)
}
if (!process.env.NO_OPEN) void openWhenReady("http://localhost:3000")
setTimeout(() => {
  const problem = preparePython()
  if (problem) return console.log(`[ai] not started: ${problem}. The store still works with its built-in assistant.`)
  console.log("[ai] starting the AI service")
  children.push(spawn(venvPython, ["-m", "uvicorn", "app.main:app", "--port", "8000"], { cwd: service, env, stdio: "inherit" }))
}, 500)
const stop = () => { for (const child of children) child.kill(); process.exit(0) }
process.on("SIGINT", stop)
process.on("SIGTERM", stop)
web.on("exit", stop)
