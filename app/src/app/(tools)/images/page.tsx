"use client"

/* eslint-disable @next/next/no-img-element -- local previews must bypass the image cache */
import { useCallback, useEffect, useMemo, useState } from "react"
import { products } from "@/design/rezalee/data/demo"
import { imagePrompt } from "@/design/rezalee/data/image-prompts"

type Pending = { key: string; dataUrl: string; id: string }

/** Centre-crop to a square and re-encode, so every source ends up the same size and format. */
async function toSquareWebp(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const size = Math.min(1024, side)
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = size
  canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size)
  return canvas.toDataURL("image/webp", 0.86)
}

// The most visible products come first.
const ORDER = ["Laptops", "Monitors", "Headphones", "Phones", "Keyboards", "Mice", "Webcams", "Docks and hubs", "Tablets", "Earbuds", "Speakers"]
const rank = (kind: string) => (ORDER.indexOf(kind) + 1 || ORDER.length + 1)
const queueAll = [...products].sort((a, b) => rank(a.kind) - rank(b.kind) || a.id.localeCompare(b.id, "en", { numeric: true }))

export default function ImageStudio() {
  const [saved, setSaved] = useState<Set<string>>(new Set())
  const [selected, setSelected] = useState("")
  const [pending, setPending] = useState<Pending[]>([])
  const [message, setMessage] = useState("")
  const [stamp, setStamp] = useState(1)
  const [showDone, setShowDone] = useState(false)

  const apply = useCallback(async (response: Response) => {
    const body = await response.json()
    if (!response.ok) { setMessage(body.error ?? "Could not save."); return false }
    setSaved(new Set<string>(body.saved)); setStamp(value => value + 1)
    return true
  }, [])
  useEffect(() => { fetch("/api/dev/images").then(apply).catch(() => setMessage("Start the app with npm run dev to use the studio.")) }, [apply])

  const queue = useMemo(() => queueAll.filter(p => !saved.has(p.id)), [saved])
  const current = queue.find(p => p.id === selected) ?? queue[0]

  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); setMessage("Prompt copied.") } catch { setMessage("Could not copy. Select the text and copy it.") } }
  const save = useCallback(async (id: string, dataUrl: string) => apply(await fetch("/api/dev/images", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, dataUrl }) })), [apply])

  // Files named after a product id (from the notebook) match themselves; the rest follow the queue in the order they were made.
  const take = useCallback(async (files: File[]) => {
    const images = files.filter(f => f.type.startsWith("image/")).sort((a, b) => a.lastModified - b.lastModified)
    if (!images.length) return
    const free = queueAll.filter(p => !saved.has(p.id)).map(p => p.id)
    const start = Math.max(0, current ? free.indexOf(current.id) : 0)
    let next = start
    const list: Pending[] = []
    for (const [index, file] of images.entries()) {
      const stem = file.name.toLowerCase().replace(/\.[a-z]+$/, "").split(/[_\- ]/)[0]
      const id = products.some(p => p.id === stem) ? stem : free[next++] ?? ""
      list.push({ key: `${file.name}-${index}`, dataUrl: await toSquareWebp(file), id })
    }
    setPending(list)
  }, [current, saved])

  useEffect(() => {
    const onPaste = async (event: ClipboardEvent) => {
      const file = [...(event.clipboardData?.files ?? [])].find(f => f.type.startsWith("image/"))
      if (!file || !current) return
      event.preventDefault()
      if (await save(current.id, await toSquareWebp(file))) {
        setSelected("")
        const following = queue.find(p => p.id !== current.id)
        setMessage(`Saved ${current.name}.`)
        if (following) navigator.clipboard.writeText(imagePrompt(following)).then(() => setMessage(`Saved ${current.name}. The next prompt is already copied.`), () => undefined)
      }
    }
    window.addEventListener("paste", onPaste)
    return () => window.removeEventListener("paste", onPaste)
  }, [current, queue, save])

  const saveAll = async () => {
    for (const item of pending) if (item.id) await save(item.id, item.dataUrl)
    setMessage(`Saved ${pending.filter(p => p.id).length} images.`); setPending([])
  }

  return <main data-theme="light" className="min-h-screen bg-[var(--rz-bg)] p-4 text-[var(--rz-text)] md:p-8" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void take([...event.dataTransfer.files]) }}>
    <div className="mx-auto max-w-5xl">
      <h1 className="font-display text-3xl font-semibold">Image studio</h1>
      <p className="mt-2 text-sm text-[var(--rz-muted)]">{saved.size} of {products.length} products have their own picture. Only what you paste or approve here appears in the store.</p>
      <div className="rz-meter mt-3" style={{ background: "var(--rz-soft)" }}><span style={{ width: `${(saved.size / products.length) * 100}%` }} /></div>

      {current && !pending.length && <section className="mt-6 rounded-3xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5">
        <p className="text-xs text-[var(--rz-muted)]">{current.kind}, {queue.length} left</p>
        <h2 className="text-xl font-semibold">{current.name}</h2>
        <p className="mt-3 rounded-xl bg-[var(--rz-soft)] p-3 text-sm leading-6">{imagePrompt(current)}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" className="rz-btn-accent" onClick={() => copy(imagePrompt(current))}>Copy prompt</button>
          <button type="button" className="rz-mini" onClick={() => setSelected(queue[(queue.indexOf(current) + 1) % queue.length].id)}>Skip</button>
          <span className="text-sm">Then paste the picture here with <kbd className="rounded border px-1">Ctrl</kbd> + <kbd className="rounded border px-1">V</kbd></span>
        </div>
      </section>}

      <label className="mt-4 block cursor-pointer rounded-2xl border-2 border-dashed border-[var(--rz-border)] p-6 text-center text-sm">Drop many pictures here, or click to choose them. No renaming needed: they follow the queue in the order you made them.
        <input type="file" accept="image/*" multiple className="sr-only" onChange={event => { void take([...(event.target.files ?? [])]); event.target.value = "" }} />
      </label>
      {message && <p role="status" className="mt-3 text-sm font-semibold">{message}</p>}

      {pending.length > 0 && <section className="mt-6">
        <div className="flex flex-wrap items-center gap-3"><button type="button" className="rz-btn-accent" onClick={saveAll}>Approve and save {pending.filter(p => p.id).length}</button><button type="button" className="rz-mini" onClick={() => setPending([])}>Cancel</button></div>
        <ul className="rz-board-grid !px-0">{pending.map(item => <li key={item.key} className="rz-tile">
          <img src={item.dataUrl} alt="" className="aspect-square w-full object-cover" />
          <div className="p-2"><select aria-label="Product for this picture" value={item.id} onChange={event => setPending(list => list.map(p => p.key === item.key ? { ...p, id: event.target.value } : p))} className="rz-add-select w-full"><option value="">Do not save</option>{queueAll.map(p => <option key={p.id} value={p.id}>{p.name} ({p.kind}){saved.has(p.id) ? " ✓" : ""}</option>)}</select></div>
        </li>)}</ul>
      </section>}

      <button type="button" className="mt-8 text-sm underline" onClick={() => setShowDone(v => !v)}>{showDone ? "Hide" : "Review"} saved pictures ({saved.size})</button>
      {showDone && <ul className="rz-board-grid !px-0">{queueAll.filter(p => saved.has(p.id)).map(p => <li key={p.id} className="rz-tile">
        <img src={`/products/${p.id}.webp?v=${stamp}`} alt={p.name} className="aspect-square w-full object-cover" />
        <div className="flex items-center justify-between gap-2 p-2 text-xs"><span>{p.name}</span><button type="button" className="rz-mini" onClick={async () => apply(await fetch(`/api/dev/images?id=${p.id}`, { method: "DELETE" }))}>Redo</button></div>
      </li>)}</ul>}
    </div>
  </main>
}
