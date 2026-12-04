"use client"

import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from "react"
import Icon from "./Icon"

export function Button({ children, className = "", variant = "primary", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" | "ghost" | "danger" }) {
  const base = "inline-flex min-h-11 items-center justify-center gap-3 rounded-xl px-5 py-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed motion-reduce:transition-none"
  const variants: Record<string, string> = {
    primary: `bg-[#e85706] text-white hover:brightness-90 focus-visible:ring-orange-500 disabled:bg-slate-600 disabled:text-white`,
    outline: `border border-[var(--rz-border)] bg-transparent text-[var(--rz-text)] hover:bg-[var(--rz-surface-elevated)] focus-visible:ring-orange-500`,
    ghost: `bg-transparent text-[var(--rz-text)] hover:bg-[var(--rz-surface-elevated)] focus-visible:ring-orange-500`,
    danger: `bg-transparent text-[#e85706] border border-[#e85706]/30 hover:bg-[#e85706]/10 focus-visible:ring-orange-500`,
  }
  return (
    <button {...props} className={`${base} ${variants[variant]} ${className}`}>
      {children}
    </button>
  )
}

export function Photo({ src, alt, className = "", fallback = true }: { src: string; alt: string; className?: string; fallback?: boolean }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className={`rz-image-wrapper ${className}`} style={{ position: "relative", display: "inline-block" }}>
      <img
        src={src}
        alt={alt}
        onError={() => setFailed(true)}
        className={`rz-image-placeholder w-full object-cover`}
      />
      {failed && fallback && (
        <div className="rz-image-fallback">
          <svg className="mx-auto h-8 w-8" viewBox="0 0 40 40" fill="none" stroke="currentColor" aria-hidden="true">
            <rect x="4" y="6" width="32" height="28" rx="3" />
            <path d="m5 29 10-11 8 8 6-6 7 9" />
            <circle cx="28" cy="14" r="3" />
          </svg>
          <p className="mt-2 text-xs">{alt} - Photo unavailable</p>
        </div>
      )}
    </div>
  )
}

export function Skeleton({ className = "", h = "h-20", w = "w-full" }: { className?: string; h?: string; w?: string }) {
  return <div className={`rz-skeleton ${h} ${w} ${className}`} />
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  useEffect(() => {
    const before = document.activeElement as HTMLElement
    const el = ref.current!
    const targets = () => Array.from(el.querySelectorAll<HTMLElement>('button:not(:disabled), input, textarea, select, [tabindex="0"]'))
    targets()[0]?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current()
      if (e.key !== "Tab") return
      const t = targets(), first = t[0], last = t[t.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus() }
    }
    document.addEventListener("keydown", key)
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = overflow; before?.focus() }
  }, [])
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="dialog-title" onMouseDown={e => e.stopPropagation()} className="max-h-[90dvh] w-full max-w-4xl overflow-auto rounded-2xl bg-[var(--rz-surface)] p-6 text-[var(--rz-text)] shadow-2xl md:p-9">
        <div className="mb-5 flex items-start justify-between gap-5">
          <h2 id="dialog-title" className="text-3xl font-medium tracking-tight">{title}</h2>
          <button aria-label="Close dialog" className="grid min-h-11 min-w-11 place-items-center rounded-full border border-black/20 focus-visible:ring-2" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Badge({ label = "Demo data · Synthetic intelligence" }: { label?: string } = {}) {
  return (
    <span className="rz-badge-demo border-current/25 px-3 py-1 text-xs">
      {label}
    </span>
  )
}

export function Wordmark() {
  return (
    <span className="inline-flex items-center overflow-hidden rounded-xl bg-[var(--rz-green)] p-1.5">
      <img src="/brand/rezalee.svg" alt="ReZalee!" className="h-10 w-auto max-w-[190px] object-contain" />
    </span>
  )
}

export function LottieSlot({ label, className = "" }: { label: string; className?: string }) {
  return (
    <div className={`lottie-slot ${className}`} aria-label={`${label} animation placeholder`}>
      <span>Animation slot · {label}</span>
    </div>
  )
}

export function ChatBubble({ role, children, className = "" }: { role: "user" | "assistant"; children: ReactNode; className?: string }) {
  const base = "max-w-[min(100%,36rem)] rounded-2xl p-4 text-sm leading-relaxed"
  const isUser = role === "user"
  return (
    <div className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"} mb-4`}>
      {isUser ? (
        <>
          <div className={`${base} bg-[var(--rz-green)] text-white ${className}`}>{children}</div>
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--rz-orange)] text-sm font-bold text-white">You</div>
        </>
      ) : (
        <>
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--rz-green)] text-sm font-bold text-white">R</div>
          <div className={`${base} border border-[var(--rz-border)] bg-[var(--rz-surface)] ${className}`}>{children}</div>
        </>
      )}
    </div>
  )
}

export function ChatInput({ value, onChange, onSubmit, disabled, placeholder }: { value: string; onChange: (v: string) => void; onSubmit: () => void; disabled?: boolean; placeholder?: string }) {
  return (
    <form onSubmit={e => { e.preventDefault(); onSubmit() }} className="flex items-center gap-2">
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder ?? "Ask REZLEE about a product..."}
        className="min-h-11 flex-1 rounded-full border border-[var(--rz-border)] bg-[var(--rz-bg)] px-4 text-sm text-[var(--rz-text)] outline-none focus:border-[var(--rz-orange)]"
        disabled={disabled}
      />
      <button type="submit" disabled={disabled || !value.trim()} className="min-h-11 min-w-11 rounded-full bg-[var(--rz-orange)] px-4 text-sm font-medium text-white disabled:opacity-40">
        Send
      </button>
    </form>
  )
}

export function ProductSkeletonCard({ className = "" }: { className?: string }) {
  return (
    <article className={`group min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-3 ${className}`}>
      <div className="relative overflow-hidden rounded-xl rz-skeleton h-48 w-full mb-3" />
      <div className="rz-skeleton h-4 w-1/3 mb-2" />
      <div className="rz-skeleton h-6 w-full mb-1" />
      <div className="rz-skeleton h-4 w-1/2" />
    </article>
  )
}

export function EmptyState({ title, description, icon = "bag", action }: { title: string; description: string; icon?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-[var(--rz-bg)]/50 text-xl">
        {icon === "bag" ? <Icon name="bag" size={32} /> : <Icon name={icon as any} size={32} />}
      </div>
      <h3 className="text-lg font-medium text-[var(--rz-text-strong)]">{title}</h3>
      <p className="mt-2 text-sm text-[var(--rz-muted)]">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function LoadingPage({ label = "Loading catalog…" }: { label?: string }) {
  return (
    <div className="grid min-h-screen place-items-center bg-[var(--rz-bg)] px-5 text-[var(--rz-text)]">
      <div className="max-w-md text-center">
        <Wordmark />
        <LottieSlot label={label} className="mx-auto mt-6 w-64 border-white/30 text-white/70" />
        <p className="mt-4 text-sm">{label}</p>
        <p className="mt-4 text-xs text-[var(--rz-muted)]">Synthetic demo catalog · No live inventory connection</p>
      </div>
    </div>
  )
}
