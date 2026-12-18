"use client"

import { useEffect, useState } from "react"
import type { FilterId } from "../../data/shop-filters"

const chip = "min-h-9 rounded-full border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-xs hover:bg-[var(--rz-soft)]"

export function ResultsBar({ count, total, filters, onRemove, onClear }: {
  count: number
  total: number
  filters: Array<{ id: FilterId; label: string }>
  onRemove: (id: FilterId) => void
  onClear: () => void
}) {
  return <div className="mb-5 flex flex-wrap items-center gap-2">
    <p aria-live="polite" className="mr-2 text-sm font-medium">{count} of {total} products</p>
    {filters.map(filter => <button key={filter.id} type="button" aria-label={`Remove filter ${filter.label}`} onClick={() => onRemove(filter.id)} className={chip}>{filter.label} ×</button>)}
    {filters.length > 0 && <button type="button" onClick={onClear} className="min-h-9 px-2 text-xs font-semibold text-[var(--rz-orange)] underline">Clear all</button>}
  </div>
}

export function NoResults({ categories, onClear, onBrowse, onAskAI }: {
  categories: string[]
  onClear: () => void
  onBrowse: (category: string) => void
  onAskAI: () => void
}) {
  return <div className="rounded-2xl border border-dashed border-[var(--rz-border)] p-10 text-center">
    <h2 className="text-2xl">No products fit these filters.</h2>
    <p className="mt-3 text-[var(--rz-muted)]">Clear the filters, try another category, or ask the assistant.</p>
    <div className="mt-5 flex flex-wrap justify-center gap-2">
      <button type="button" onClick={onClear} className="min-h-11 rounded-lg bg-[var(--rz-orange-action)] px-4 text-sm font-semibold text-[var(--rz-bg)]">Clear filters</button>
      <button type="button" onClick={onAskAI} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Ask AI</button>
    </div>
    <div className="mt-5 flex flex-wrap justify-center gap-2">{categories.slice(0, 6).map(category => <button key={category} type="button" onClick={() => onBrowse(category)} className={chip}>{category}</button>)}</div>
  </div>
}

export function CompareChips({ products, onRemove }: { products: Array<{ id: string; name: string }>; onRemove: (id: string) => void }) {
  return <div className="mb-2 flex flex-wrap gap-2 px-2">
    {products.map(product => <button key={product.id} type="button" aria-label={`Remove ${product.name} from comparison`} onClick={() => onRemove(product.id)} className={`${chip} max-w-[220px] truncate`}>{product.name} ×</button>)}
  </div>
}

export function BackToTop({ reducedMotion }: { reducedMotion: boolean }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 800)
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])
  if (!visible) return null
  return <button type="button" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" })} className="fixed bottom-24 right-5 z-20 grid h-11 w-11 place-items-center rounded-full border border-[var(--rz-border)] bg-[var(--rz-surface)] text-lg shadow-lg">↑</button>
}

export function CopyButton({ text, label, className = chip }: { text: () => string; label: string; className?: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle")
  useEffect(() => {
    if (status === "idle") return
    const timer = window.setTimeout(() => setStatus("idle"), 2000)
    return () => window.clearTimeout(timer)
  }, [status])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text())
      setStatus("copied")
    } catch {
      setStatus("failed")
    }
  }
  return <button type="button" onClick={() => void copy()} className={className}>{status === "copied" ? "✓ Copied" : status === "failed" ? "Copy failed" : label}</button>
}

export function ConfirmButton({ label, confirmLabel, onConfirm }: { label: string; confirmLabel: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  return <button type="button" onBlur={() => setArmed(false)} onClick={() => { if (armed) { onConfirm(); setArmed(false) } else setArmed(true) }} className={`${chip} ${armed ? "text-[var(--rz-danger)]" : ""}`}>{armed ? confirmLabel : label}</button>
}
