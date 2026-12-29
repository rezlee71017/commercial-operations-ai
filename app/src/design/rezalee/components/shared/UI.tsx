import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes } from "react"
import Image from "next/image"
import Icon from "./Icon"

export function Button({ children, className = "", block = false, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { block?: boolean }) {
  return <button {...props} className={`inline-flex min-h-11 items-center justify-center gap-3 rounded-xl bg-[var(--rz-orange)] px-5 py-3 text-sm font-semibold text-[var(--rz-bg)] transition hover:brightness-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rz-orange-action)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[var(--rz-muted)] motion-reduce:transition-none ${block ? "w-full" : ""} ${className}`}>{children}</button>
}
export function Photo({ src, alt, className = "", illustrative = false, fallbackSrc }: { src: string; alt: string; className?: string; illustrative?: boolean; fallbackSrc?: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const primaryFailed = failedSrc === src
  const fallbackFailed = Boolean(fallbackSrc && failedSrc === fallbackSrc)
  if ((primaryFailed && (!fallbackSrc || fallbackSrc === src)) || fallbackFailed) {
    return (
      <div className={`grid place-items-center bg-[var(--rz-soft)] text-[var(--rz-text)] ${className}`} role="img" aria-label={`${alt} · Photo unavailable`}>
        <div className="p-5 text-center">
          <svg className="mx-auto h-10 w-10" viewBox="0 0 40 40" fill="none" stroke="currentColor" aria-hidden="true"><rect x="4" y="6" width="32" height="28" rx="3"/><path d="m5 29 10-11 8 8 6-6 7 9"/><circle cx="28" cy="14" r="3"/></svg>
          <p className="mt-2 text-sm">{alt} · Photo unavailable</p>
        </div>
      </div>
    )
  }
  const showFallback = primaryFailed && fallbackSrc && fallbackSrc !== src
  const showIllustrativeLabel = illustrative && (className.includes("aspect-") || className.includes("w-full") || className.includes("h-full"))
  const wrapperClass = className.includes("absolute") ? `overflow-hidden ${className}` : `relative overflow-hidden ${className}`
  return <div className={wrapperClass}>
    <Image unoptimized loading="eager" width={800} height={600} src={showFallback ? fallbackSrc : src} alt={alt} onError={() => setFailedSrc(showFallback ? fallbackSrc! : src)} decoding="async" className="h-full w-full object-cover" />
    {showIllustrativeLabel && <span className="absolute bottom-2 right-2 rounded-full bg-[var(--rz-green)]/90 px-2 py-1 text-xs font-medium text-[var(--rz-bg)] shadow-sm">Illustrative image</span>}
  </div>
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
  return <div className="rz-modal-backdrop fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={onClose}>
    <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="dialog-title" onMouseDown={e => e.stopPropagation()} className="rz-modal-panel max-h-[90dvh] w-full max-w-4xl overflow-auto rounded-2xl bg-[var(--rz-surface)] p-6 text-[var(--rz-text)] shadow-2xl md:p-9">
      <div className="mb-5 flex items-start justify-between gap-5"><h2 id="dialog-title" className="text-3xl font-medium tracking-tight">{title}</h2><button aria-label="Close dialog" className="grid min-h-11 min-w-11 place-items-center rounded-full border border-black/20 focus-visible:ring-2" onClick={onClose}><Icon name="close" /></button></div>{children}
    </div>
  </div>
}

export function Drawer({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  useEffect(() => {
    const before = document.activeElement as HTMLElement
    const el = ref.current
    if (!el) return
    const targets = () => Array.from(el.querySelectorAll<HTMLElement>('button:not(:disabled), input, textarea, select, [tabindex="0"]'))
    targets()[0]?.focus()
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current()
      if (event.key !== "Tab") return
      const items = targets(), first = items[0], last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener("keydown", key)
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = overflow; before?.focus() }
  }, [])
  return <div className="rz-drawer-backdrop fixed inset-0 z-50 bg-black/55 backdrop-blur-sm" onMouseDown={onClose}><aside ref={ref} role="dialog" aria-modal="true" aria-labelledby="drawer-title" onMouseDown={event => event.stopPropagation()} className="rz-drawer-panel absolute inset-y-0 right-0 flex h-dvh w-full max-w-xl flex-col overflow-y-auto border-l border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 text-[var(--rz-text)] shadow-2xl sm:p-7"><div className="mb-5 flex items-start justify-between gap-5"><h2 id="drawer-title" className="text-2xl font-semibold tracking-tight">{title}</h2><button aria-label="Close drawer" className="grid min-h-11 min-w-11 place-items-center rounded-full border border-[var(--rz-border)]" onClick={onClose}><Icon name="close" /></button></div>{children}</aside></div>
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "brand" | "ai" | "warning" }) {
  const tones = { neutral: "bg-[var(--rz-soft)] text-[var(--rz-muted)]", brand: "bg-[var(--rz-green-soft)] text-[var(--rz-green)]", ai: "bg-[var(--rz-orange-soft)] text-[var(--rz-orange)]", warning: "bg-[var(--rz-warning-soft)] text-[var(--rz-warning)]" }
  return <span className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-medium ${tones[tone]}`}>{children}</span>
}
export function Wordmark() {
  return <span className="inline-flex items-center overflow-hidden rounded-xl bg-[#023530] px-3 py-1.5">
    <Image unoptimized width={190} height={40} src="/brand/rezalee.svg" alt="Rezalee" className="h-10 w-auto max-w-[190px] object-contain" />
  </span>
}


export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rz-card ${className}`}>{children}</section>
}

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`min-h-11 w-full rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm text-[var(--rz-text)] placeholder:text-[var(--rz-muted)] ${className}`} />
}

export function EmptyState({ title, description, action, children }: { title?: string; description?: string; action?: ReactNode; children?: ReactNode }) {
  return <div className="grid min-h-44 place-items-center rounded-2xl border border-dashed border-[var(--rz-border)] bg-[var(--rz-soft)] p-6 text-center"><div><span className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-[var(--rz-orange-soft)] text-[var(--rz-orange)]"><Icon name="spark" /></span>{title && <h3 className="mt-3 font-semibold">{title}</h3>}{children && <p className="mx-auto mt-3 max-w-md text-sm text-[var(--rz-muted)]">{children}</p>}{description && <p className="mx-auto mt-1 max-w-md text-sm text-[var(--rz-muted)]">{description}</p>}{action && <div className="mt-4">{action}</div>}</div></div>
}

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: readonly T[]; onChange: (value: T) => void }) {
  return <div role="tablist" className="flex flex-wrap gap-1 rounded-xl bg-[var(--rz-soft)] p-1">{options.map(option => <button key={option} type="button" role="tab" aria-selected={value === option} onClick={() => onChange(option)} className={`min-h-10 rounded-lg px-3 text-sm ${value === option ? "bg-[var(--rz-surface)] font-semibold text-[var(--rz-text)] shadow-sm" : "text-[var(--rz-muted)]"}`}>{option}</button>)}</div>
}

export function Table({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className="overflow-x-auto rounded-2xl border border-[var(--rz-border)]"><table className={`w-full border-collapse text-left text-sm ${className}`}>{children}</table></div>
}
