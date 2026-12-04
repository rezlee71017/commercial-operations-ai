"use client"

import { useEffect, useState } from "react"
import type { Proposal, PublicProduct } from "../../types"
import { compatibility, money, getBundleQuote, type BundleQuote } from "../../data/api"
import { Button, Photo } from "../shared/UI"

export default function BundleSection({ products, proposal, onAddToCart }: {
  products: PublicProduct[]
  proposal: Proposal
  onAddToCart: (proposal: Proposal) => void
}) {
  const [draft, setDraft] = useState(proposal)
  const [addition, setAddition] = useState("")
  const [quote, setQuote] = useState<BundleQuote | null>(null)
  const [quoteError, setQuoteError] = useState("")

  // Reset draft when proposal changes
  if (draft.id !== proposal.id || JSON.stringify(draft.items) !== JSON.stringify(proposal.items)) {
    setDraft(proposal)
    setQuote(null)
    setQuoteError("")
  }

  useEffect(() => {
    let active = true
    getBundleQuote(draft, products).then(result => { if (active) setQuote(result) }).catch(() => { if (active) setQuoteError("Bundle pricing is temporarily unavailable.") })
    return () => { active = false }
  }, [draft, products])

  const items = quote?.items ?? []
  const primary = items[0]?.product
  const confirmed = items.length > 1 && !!primary && items.slice(1).every(line => compatibility(primary, line.product))
  const invalid = !quote || quote.missingProductIds.length > 0 || items.length !== draft.items.length

  return (
    <section className="border-y border-[var(--rz-border)] bg-[var(--rz-bg)] px-5 py-12 md:px-12">
      <div className="mx-auto grid max-w-[1344px] items-start gap-8 lg:grid-cols-[.9fr_1.1fr]">
        <div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-[.18em] text-[var(--rz-text)]">Connected by design · Bundle studio</p>
          <h2 className="font-display text-4xl font-medium leading-tight tracking-tight">{draft.name || "Your connected setup"}</h2>
          <p className="my-5 max-w-lg text-sm leading-7 text-[var(--rz-muted)]">{draft.explanation}</p>
          <div className="mb-5 inline-flex rounded-full border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 py-2 text-xs text-[var(--rz-text)]">
            {confirmed ? "✓ Demo compatibility relationships confirmed" : "Compatibility not confirmed for every item"}
          </div>
          <div className="mb-5 flex flex-wrap items-center gap-4">
            {quote ? (
              <>
                <span className="text-[var(--rz-muted)] line-through">{money(quote.subtotalCents)}</span>
                <strong className="font-display text-4xl">{money(quote.totalCents)}</strong>
                <span className="rounded-full bg-[#fbe4d5] px-3 py-2 text-xs font-semibold text-[#9a3b08]">{draft.discountPct}% bundle discount</span>
              </>
            ) : (
              <span className="text-sm text-[var(--rz-muted)]">Loading bundle quote…</span>
            )}
          </div>
          {quoteError && <p role="alert" className="mb-3 text-sm text-red-800">{quoteError}</p>}
          {quote?.missingProductIds.length ? <p role="alert" className="mb-3 text-sm text-red-800">Some products in this published bundle are missing from the current catalog.</p> : null}
          <Button disabled={invalid || items.length < 2 || items.some(line => line.product.stock < line.qty)} onClick={() => onAddToCart(draft)}>Add {items.length} items to bag →</Button>
          <p className="mt-3 text-xs text-[var(--rz-muted)]">Quote supplied by the catalog data layer. Minimum two items. No real checkout.</p>
        </div>

        <div className="space-y-3">
          {items.map(({ product, qty }) => (
            <article key={product.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] p-3 shadow-sm md:gap-5">
              <Photo src={product.imageUrl} alt={product.name} className="h-20 w-20 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-[var(--rz-muted)]">{product.brand} · {product.kind}</p>
                <h3 className="my-1 text-sm font-semibold">{product.name}</h3>
                <p className="text-sm">{money(quote?.items.find(line => line.product.id === product.id)?.unitPriceCents ?? product.priceCents)} · {qty}</p>
              </div>
              <button aria-label={`Remove ${product.name} from bundle`} onClick={() => setDraft(current => ({ ...current, items: current.items.filter(item => item.productId !== product.id) }))} className="min-h-11 px-2 text-xs text-[var(--rz-muted)] underline">Remove</button>
            </article>
          ))}

          <div className="flex gap-2">
            <select value={addition} onChange={event => setAddition(event.target.value)} aria-label="Add product to bundle" className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface-elevated)] px-3 text-sm">
              <option value="">Add an available product…</option>
              {products.filter(product => product.stock > 0 && !draft.items.some(item => item.productId === product.id)).map(product => (
                <option key={product.id} value={product.id}>{product.name} · {money(product.priceCents)}</option>
              ))}
            </select>
            <Button disabled={!addition} onClick={() => { setDraft(current => ({ ...current, items: [...current.items, { productId: addition, qty: 1 }] })); setAddition("") }}>Add</Button>
          </div>
          <button onClick={() => setDraft(proposal)} className="min-h-11 text-xs text-[var(--rz-text)] underline">Reset to published bundle</button>
        </div>
      </div>
    </section>
  )
}
