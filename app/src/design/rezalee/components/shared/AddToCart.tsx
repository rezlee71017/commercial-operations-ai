"use client"

import { useState } from "react"

/** Quantity stepper plus add button. Each instance tracks only its own product. */
export function AddToCart({ name, stock, inCart, pending, onAdd }: { name: string; stock: number; inCart: number; pending: boolean; onAdd: (qty: number) => unknown }) {
  const [qty, setQty] = useState(1)
  const left = Math.max(0, stock - inCart)
  const value = Math.min(qty, Math.max(1, left))
  const step = "min-h-10 min-w-9 text-sm disabled:opacity-40"
  return <div className="w-full">
    <div className="flex gap-2">
      <div role="group" aria-label={`Quantity of ${name}`} className="flex items-center rounded-lg border border-[var(--rz-border)]">
        <button type="button" aria-label="Decrease quantity" className={step} disabled={value <= 1 || pending} onClick={() => setQty(value - 1)}>−</button>
        <span className="min-w-6 text-center text-xs" aria-live="polite">{value}</span>
        <button type="button" aria-label="Increase quantity" className={step} disabled={value >= left || pending} onClick={() => setQty(value + 1)}>+</button>
      </div>
      <button type="button" disabled={!left || pending} onClick={() => void onAdd(value)} className="min-h-10 flex-1 whitespace-nowrap rounded-lg bg-[var(--rz-green)] px-2 text-xs font-semibold text-[var(--rz-bg)] disabled:opacity-40">{pending ? "Adding…" : left ? "Add to cart" : stock ? "All stock in bag" : "Out of stock"}</button>
    </div>
    {inCart > 0 && <p className="mt-1 text-[11px] text-[var(--rz-muted)]">{inCart} in your bag, {left} more available</p>}
  </div>
}
