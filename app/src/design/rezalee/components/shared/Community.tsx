"use client"

import { useCallback, useEffect, useState } from "react"
import { withOperatorToken } from "../../../../core/operator-auth-client"

export type Post = { id: number; productId: string; parentId: number | null; type: string; author: string; role: string; rating: number | null; body: string; likes: number; dislikes: number; isSample: boolean; createdAt: string }
export type Stat = { id: string; count: number; avg: number; score: number; units: number }

export async function send(body: object, token = "") {
  const res = await fetch("/api/community", { method: "POST", headers: withOperatorToken({ "Content-Type": "application/json" }, token), body: JSON.stringify(body) })
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Could not save. Try again.")
}
function visitor() {
  try {
    const id = localStorage.getItem("rezalee.visitor") ?? `visitor-${Math.random().toString(36).slice(2, 12)}`
    localStorage.setItem("rezalee.visitor", id)
    return id
  } catch { return "visitor-private" }
}

// One shared request for every star line on the page.
let cache: Promise<Stat[]> | null = null
const resetStats = () => { cache = null }
export function useStats() {
  const [stats, setStats] = useState<Stat[]>([])
  useEffect(() => {
    cache ??= fetch("/api/community?stats").then(r => (r.ok ? r.json() : [])).catch(() => [])
    let live = true
    void cache.then(s => { if (live) setStats(s) })
    return () => { live = false }
  }, [])
  return stats
}
export function Stars({ productId }: { productId: string }) {
  const s = useStats().find(x => x.id === productId)
  return s ? <span className="block text-xs text-[var(--rz-muted)]" aria-label={`Rated ${s.avg.toFixed(1)} out of 5 from ${s.count} reviews`}><span className="text-[var(--rz-orange)]">★</span> {s.avg.toFixed(1)} ({s.count})</span> : null
}

const field = "min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"
const small = "min-h-8 rounded-md border border-[var(--rz-border)] px-2 text-xs"

/** Reviews and questions for one product, or store-wide feedback when productId is empty. */
export function Community({ productId }: { productId: string }) {
  const [posts, setPosts] = useState<Post[]>([])
  const [type, setType] = useState<"review" | "question">("review")
  const [sort, setSort] = useState("new")
  const [form, setForm] = useState({ author: "", body: "", rating: 5 })
  const [replyTo, setReplyTo] = useState<number | null>(null)
  const [reply, setReply] = useState("")
  const [error, setError] = useState("")
  const load = useCallback(() => fetch(`/api/community?productId=${encodeURIComponent(productId)}`).then(r => (r.ok ? r.json() : Promise.reject())).then(setPosts).catch(() => setError("Comments could not be loaded.")), [productId])
  useEffect(() => { void load() }, [load])
  const act = async (body: object) => {
    try { await send(body); setError(""); resetStats(); await load(); return true } catch (e) { setError(e instanceof Error ? e.message : "Could not save."); return false }
  }
  const reviews = posts.filter(p => p.type === "review")
  const top = posts.filter(p => p.type === type && !p.parentId).sort((a, b) => sort === "helpful" ? (b.likes - b.dislikes) - (a.likes - a.dislikes) : sort === "rating" ? (b.rating ?? 0) - (a.rating ?? 0) : +new Date(b.createdAt) - +new Date(a.createdAt))
  const avg = reviews.length ? reviews.reduce((a, p) => a + (p.rating ?? 0), 0) / reviews.length : 0
  const common = (rows: Post[]) => [...rows].sort((a, b) => (b.likes - b.dislikes) - (a.likes - a.dislikes))[0]?.body
  const praise = common(reviews.filter(p => (p.rating ?? 0) >= 4)), complaint = common(reviews.filter(p => (p.rating ?? 5) <= 3))
  const item = (p: Post) => <li key={p.id} className="rounded-xl border border-[var(--rz-border)] p-3">
    <p className="text-xs text-[var(--rz-muted)]"><strong className="text-[var(--rz-text)]">{p.author}</strong>{p.role === "seller" ? " · Seller" : ""}{p.isSample ? " · Sample" : ""} · {new Date(p.createdAt).toLocaleDateString()}</p>
    {p.rating && <p className="text-sm text-[var(--rz-orange)]" aria-label={`${p.rating} out of 5`}>{"★".repeat(p.rating)}{"☆".repeat(5 - p.rating)}</p>}
    <p className="mt-1 text-sm">{p.body}</p>
    <div className="mt-2 flex gap-2">
      <button className={small} aria-label="Like" onClick={() => void act({ action: "vote", postId: p.id, visitor: visitor(), value: 1 })}>👍 {p.likes}</button>
      <button className={small} aria-label="Dislike" onClick={() => void act({ action: "vote", postId: p.id, visitor: visitor(), value: -1 })}>👎 {p.dislikes}</button>
      {!p.parentId && <button className={small} onClick={() => { setReplyTo(replyTo === p.id ? null : p.id); setReply("") }}>Reply</button>}
    </div>
    {replyTo === p.id && <div className="mt-2 flex gap-2"><input aria-label="Your reply" className={field} value={reply} maxLength={600} onChange={e => setReply(e.target.value)} placeholder="Write a reply" /><button className={small} disabled={reply.trim().length < 2} onClick={async () => { if (await act({ action: "post", type: "reply", productId, parentId: p.id, author: form.author.trim() || "Customer", body: reply })) setReplyTo(null) }}>Send</button></div>}
    <ul className="mt-2 space-y-2 pl-4">{posts.filter(r => r.parentId === p.id).map(item)}</ul>
  </li>
  return <section className="mt-6" aria-label={productId ? "Reviews and questions" : "Store feedback"}>
    <h3 className="text-sm font-semibold">{productId ? "Reviews and questions" : "Tell us about the store"}</h3>
    {reviews.length > 0 && <div className="mt-2 rounded-xl bg-[var(--rz-soft)] p-3 text-sm">
      <p><strong>{avg.toFixed(1)} of 5</strong> from {reviews.length} reviews ({reviews.filter(p => (p.rating ?? 0) >= 4).length} positive){reviews.some(p => p.isSample) ? ", includes sample data" : ""}</p>
      {praise && <p className="mt-1 text-xs">Most helpful praise: {praise}</p>}{complaint && <p className="mt-1 text-xs">Most helpful concern: {complaint}</p>}
    </div>}
    <div className="mt-3 flex flex-wrap gap-2">{(["review", "question"] as const).map(t => <button key={t} aria-pressed={type === t} className={`${small} ${type === t ? "bg-[var(--rz-soft)] font-semibold" : ""}`} onClick={() => setType(t)}>{t === "review" ? "Reviews" : "Questions"} ({posts.filter(p => p.type === t).length})</button>)}<select aria-label="Sort comments" className={small} value={sort} onChange={e => setSort(e.target.value)}><option value="new">Newest</option><option value="helpful">Most helpful</option><option value="rating">Highest rating</option></select></div>
    <div className="mt-3 space-y-2">
      <div className="flex gap-2"><input aria-label="Your name" className={field} value={form.author} maxLength={40} onChange={e => setForm({ ...form, author: e.target.value })} placeholder="Your name" />{type === "review" && <select aria-label="Your rating" className={small} value={form.rating} onChange={e => setForm({ ...form, rating: Number(e.target.value) })}>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} ★</option>)}</select>}</div>
      <textarea aria-label="Your comment" className={`${field} py-2`} value={form.body} maxLength={600} onChange={e => setForm({ ...form, body: e.target.value })} placeholder={type === "review" ? "Share your experience" : "Ask a question"} />
      <button className="min-h-10 rounded-lg bg-[var(--rz-green)] px-4 text-sm font-semibold text-[var(--rz-bg)] disabled:opacity-40" disabled={!form.author.trim() || form.body.trim().length < 2} onClick={async () => { if (await act({ action: "post", type, productId, ...form })) setForm({ ...form, body: "" }) }}>Post {type}</button>
    </div>
    {error && <p role="alert" className="mt-2 text-xs text-[var(--rz-danger)]">{error}</p>}
    <ul className="mt-3 max-h-[480px] space-y-2 overflow-y-auto">{top.map(item)}</ul>
  </section>
}

/** Where the shopper is: planning, pricing a package, or buying. */
export function FlowSteps({ at }: { at: "plan" | "bundle" | "cart" }) {
  const steps = [["plan", "Plan", "what you need"], ["bundle", "Bundle", "package price"], ["cart", "Cart", "what you buy now"]] as const
  return <ol className="mb-3 flex gap-2 text-xs">{steps.map(([id, name, note]) => <li key={id} aria-current={at === id ? "step" : undefined} className={`flex-1 rounded-lg border px-2 py-1 ${at === id ? "border-[var(--rz-green)] font-semibold" : "border-[var(--rz-border)] text-[var(--rz-muted)]"}`}>{name}<span className="block font-normal">{note}</span></li>)}</ol>
}
