import { useState } from "react"

const examples = ["Create a remote-work bundle under $300", "Create a travel bundle with audio and power", "Build a creator desk setup"]

/** The seller describes a bundle in words; the result waits in Approvals and changes nothing by itself. */
export default function RequestBox({ onSubmit, onDone }: { onSubmit: (request: string) => Promise<void> | void; onDone: () => void }) {
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const send = async () => {
    if (!text.trim() || busy) return
    setBusy(true); setError("")
    try { await onSubmit(text.trim()); setText(""); onDone() }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The request could not be sent.") }
    finally { setBusy(false) }
  }
  return <section className="mb-6 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5">
    <h2 className="text-lg font-semibold">Ask for a new bundle</h2>
    <p className="mt-1 text-xs text-[var(--rz-muted)]">Describe it in English. It is checked against your rules and waits for your approval.</p>
    <form onSubmit={event => { event.preventDefault(); void send() }} className="mt-3 flex flex-wrap gap-2">
      <input aria-label="Bundle request" value={text} maxLength={500} onChange={e => setText(e.target.value)} placeholder="Create a study bundle under $150" className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm" />
      <button type="submit" disabled={busy || !text.trim()} className="min-h-11 rounded-lg bg-[var(--rz-orange-action)] px-4 text-sm font-semibold text-[var(--rz-bg)] disabled:opacity-40">{busy ? "Working…" : "Prepare proposal"}</button>
    </form>
    <div className="mt-2 flex flex-wrap gap-2">{examples.map(example => <button key={example} type="button" onClick={() => setText(example)} className="min-h-8 rounded-full border border-[var(--rz-border)] px-3 text-xs">{example}</button>)}</div>
    {error && <p role="alert" className="mt-2 text-sm text-[var(--rz-danger)]">{error}</p>}
  </section>
}
