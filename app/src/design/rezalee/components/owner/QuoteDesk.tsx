import { useState } from "react"
import type { MerchantProduct, Rules } from "../../types"
import { money } from "../../data/api"
import { bulkEstimate, marginAt, maxSafePct } from "../../data/bulk-quote"
import type { LocalQuoteRequest } from "../../data/local-commerce"
import { Badge, Button, Card } from "../shared/UI"

export function QuoteCard({ quote, products, rules, onUpdate }: { quote: LocalQuoteRequest; products: MerchantProduct[]; rules: Rules; onUpdate: (patch: Partial<LocalQuoteRequest>) => void }) {
  const lines = quote.productIds.flatMap(id => { const product = products.find(p => p.id === id); return product ? [{ product, qty: quote.quantities[id] ?? 1 }] : [] })
  const estimate = bulkEstimate(lines)
  const safe = maxSafePct(lines, rules)
  const [pct, setPct] = useState(String(quote.offerPct ?? Math.min(safe, Math.max(estimate.pct, quote.targetPct ?? 0))))
  const [note, setNote] = useState(quote.sellerNote ?? "")
  const value = Number(pct)
  const allowed = pct !== "" && value >= 0 && value <= safe
  const open = quote.status === "submitted" || quote.status === "reviewing" || quote.status === "quoted"
  return <Card className="p-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><strong>{quote.customerName}</strong><p className="mt-1 text-xs text-[var(--rz-muted)]">{quote.contact} · {new Date(quote.createdAt).toLocaleString()}</p></div><Badge>{quote.status}</Badge></div>
    <ul className="mt-3 text-sm">{lines.map(l => <li key={l.product.id}>{l.qty} × {l.product.name}</li>)}</ul>
    <p className="mt-2 text-xs text-[var(--rz-muted)]">{money(estimate.listCents)} list · published tier {estimate.pct}% · buyer hopes for {quote.targetPct ?? "—"}% · rules allow up to {safe}%{quote.notes ? ` · “${quote.notes}”` : ""}</p>
    {open && lines.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
      <label>Offer % <input type="number" min={0} max={safe} value={pct} onChange={e => setPct(e.target.value)} className="min-h-10 w-20 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2" /></label>
      <input aria-label="Message to buyer" placeholder="Message to buyer" value={note} onChange={e => setNote(e.target.value)} className="min-h-10 min-w-0 flex-1 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3" />
      <Button disabled={!allowed} onClick={() => onUpdate({ status: "quoted", offerPct: value, sellerNote: note.trim() || undefined })}>Send offer</Button>
      <button type="button" onClick={() => onUpdate({ status: "closed" })} className="underline">Close</button>
      <p className={`w-full ${allowed ? "text-[var(--rz-muted)]" : "text-[var(--rz-danger)]"}`}>{allowed ? `${money(Math.round(estimate.listCents * (100 - value) / 100))} · margin ${marginAt(lines, value).toFixed(1)}%` : `Outside store rules: margin floor ${rules.minMarginPct}%, discount cap ${rules.maxDiscountPct}%.`}</p>
    </div>}
    {!open && quote.offerPct !== undefined && <p className="mt-2 text-xs">Offered {quote.offerPct}% off.</p>}
  </Card>
}
