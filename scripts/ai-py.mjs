// Runs a Python module of the AI service inside its own virtual environment.
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"

const service = path.resolve(import.meta.dirname, "..", "ai-service")
const python = path.join(service, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python")
if (!existsSync(python)) { console.error("Run npm run dev:all once first; it creates ai-service/.venv."); process.exit(1) }
process.exit(spawnSync(python, ["-m", ...process.argv.slice(2)], { cwd: service, stdio: "inherit" }).status ?? 1)
