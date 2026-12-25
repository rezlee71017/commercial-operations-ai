import { readdir, unlink, writeFile } from "node:fs/promises"
import path from "node:path"
import { NextResponse } from "next/server"
import { products } from "@/design/rezalee/data/demo"

export const dynamic = "force-dynamic"

// Writes files into the repository, so it exists only on the developer's own machine.
function allowed(req: Request) {
  const host = (req.headers.get("host") ?? "").replace(/:\d+$/, "")
  const origin = req.headers.get("origin")
  const local = (name: string) => name === "localhost" || name === "127.0.0.1"
  return process.env.NODE_ENV !== "production" && local(host) && (!origin || local(new URL(origin).hostname))
}
const folder = () => path.join(process.cwd(), "public/products")
const manifest = () => path.join(process.cwd(), "src/design/rezalee/data/image-manifest.json")
const known = new Set(products.map(p => p.id))

async function saved(): Promise<string[]> {
  return (await readdir(folder())).filter(f => f.endsWith(".webp")).map(f => f.slice(0, -5)).filter(id => known.has(id)).sort()
}
async function refresh() {
  const ids = await saved()
  await writeFile(manifest(), `${JSON.stringify(ids)}\n`)
  return ids
}
const denied = () => NextResponse.json({ error: "The image studio works only on your own machine (npm run dev)." }, { status: 403 })

export async function GET(req: Request) {
  if (!allowed(req)) return denied()
  return NextResponse.json({ saved: await saved() })
}

export async function POST(req: Request) {
  if (!allowed(req)) return denied()
  const body = (await req.json().catch(() => null)) as { id?: unknown; dataUrl?: unknown } | null
  const match = typeof body?.dataUrl === "string" ? body.dataUrl.match(/^data:image\/webp;base64,([A-Za-z0-9+/=]+)$/) : null
  if (typeof body?.id !== "string" || !known.has(body.id) || !match) return NextResponse.json({ error: "Unknown product or not a WebP image." }, { status: 400 })
  const bytes = Buffer.from(match[1], "base64")
  if (bytes.length > 3_000_000) return NextResponse.json({ error: "Image is too large." }, { status: 413 })
  await writeFile(path.join(folder(), `${body.id}.webp`), bytes)
  return NextResponse.json({ saved: await refresh() })
}

export async function DELETE(req: Request) {
  if (!allowed(req)) return denied()
  const id = new URL(req.url).searchParams.get("id") ?? ""
  if (!known.has(id)) return NextResponse.json({ error: "Unknown product." }, { status: 400 })
  await unlink(path.join(folder(), `${id}.webp`)).catch(() => undefined)
  return NextResponse.json({ saved: await refresh() })
}
