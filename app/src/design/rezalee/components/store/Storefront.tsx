import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import type { MerchantProduct, Proposal, PublicProduct, Rules } from "../../types"
import { heroImage, money, categories, bundle as bundleSeed } from "../../data/api"
import { Button, Modal, Photo, Wordmark } from "../shared/UI"
import Icon from "../shared/Icon"
import { CompareView, ProductDetail } from "./ShoppingTools"
import BundleSection from "../bundle/BundleSection"
import { GiftFinder, MySetupPanel } from "./GiftAndSetup"
import { StarterPacks } from "./StarterPacks"
import { setupSteps } from "../../data/setup-guide"
import { usePersistedState } from "../../hooks/usePersistedState"
import { isStorefrontFilters, isStringArray, type StorefrontFilters, type StorefrontState } from "../../data/persistence"
import { trackEvent } from "../../data/events"
import { activeFilters, DEFAULT_MAX_PRICE, type FilterId } from "../../data/shop-filters"
import { BackToTop, CompareChips, ConfirmButton, NoResults, ResultsBar } from "./ShopExtras"
import { hasPreferences, preferenceMatches, rankByPreferences } from "../../data/preferences"
import { productFallback } from "../../data/productImages"
import { resolveRezaleeRoute, routeForStoreView } from "../../data/routes"
import { quoteRequestsRepository, type CustomerPreviewOrder, type LocalQuoteRequest } from "../../data/local-commerce"

type Props = {
  missionPanel?: ReactNode
  onUseInPlan?: (id: string) => void
  watchedIds?: string[]
  onToggleWatch?: (id: string) => void
  bundles: Proposal[]
  rules: Rules
  onAddBundle: (proposal: Proposal) => Promise<boolean> | boolean
  products: MerchantProduct[]
  cartCount: number
  cartPending: boolean
  onAddToCart: (id: string, openCart?: boolean) => Promise<boolean> | boolean
  onOpenCart: () => void
  onSignIn: () => void
  onOpenAI: (initialMessage?: string, productId?: string, context?: { comparedIds?: string[]; scenario?: string }) => void
  themeMode: "light" | "dark" | "system"
  onSetTheme: (mode: "light" | "dark" | "system") => void
  selectedCompareIds: string[]
  onToggleCompare: (id: string) => void
  customerOrders: CustomerPreviewOrder[]
  onReorder: (order: CustomerPreviewOrder) => Promise<boolean>
  onRequestReturn: (order: CustomerPreviewOrder, productIds: string[], reason: string) => void
}
const isBoolean = (value: unknown): value is boolean => typeof value === "boolean"
const isDensity = (value: unknown): value is "comfortable" | "compact" => value === "comfortable" || value === "compact"
type CustomerAddress = { id: string; label: string; recipient: string; address: string; city: string; postalCode: string; isDefault: boolean }
const isCustomerAddresses = (value: unknown): value is CustomerAddress[] => Array.isArray(value) && value.every(item => item && typeof item.id === "string" && typeof item.label === "string" && typeof item.recipient === "string" && typeof item.address === "string" && typeof item.city === "string" && typeof item.postalCode === "string" && typeof item.isDefault === "boolean")
const ADVISOR_PROMPTS = [
  "Find headphones for commuting",
  "Build a portable work setup",
  "Find a phone within my budget",
]

export function ProductCard({ product: p, onAddToCart, onCompare, onOpen, selected = false, reason, cartPending = false, wishlisted = false, onToggleWishlist, listMode = false }: {
  product: PublicProduct
  onAddToCart: (id: string) => void
  onCompare: (id: string) => void
  onOpen: (p: PublicProduct) => void
  selected?: boolean
  reason?: boolean
  cartPending?: boolean
  wishlisted?: boolean
  onToggleWishlist?: (id: string) => void
  listMode?: boolean
}) {
  return <article className={`group min-w-0 rounded-2xl border bg-[var(--rz-surface)] p-3 transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-black/5 motion-reduce:transform-none motion-reduce:transition-none ${listMode ? "flex items-center gap-4 hover:translate-y-0" : ""} ${selected ? "border-[var(--rz-orange)] ring-1 ring-[var(--rz-orange-action)]" : "border-[var(--rz-border)]"}`}>
    <div className={`rz-image-zoom relative overflow-hidden rounded-xl bg-[var(--rz-soft)] ${listMode ? "w-36 shrink-0 sm:w-44" : ""}`}>
      <button className="block w-full focus-visible:ring-2 focus-visible:ring-[var(--rz-orange-action)]" onClick={() => onOpen(p)} aria-label={`View ${p.name}`}><Photo src={p.imageUrl} alt={`${p.name} · representative ${p.kind.toLowerCase()} photography`} fallbackSrc={productFallback(p.category)} className="aspect-square w-full" /></button>
      <span className="absolute left-3 top-3 rounded-md bg-[var(--rz-surface)] px-2 py-1 text-xs font-semibold text-[var(--rz-text)]">{p.brand}</span>
      {onToggleWishlist && <button type="button" aria-label={wishlisted ? `Remove ${p.name} from wishlist` : `Add ${p.name} to wishlist`} aria-pressed={wishlisted} onClick={() => onToggleWishlist(p.id)} className={`absolute right-3 top-3 grid min-h-10 min-w-10 place-items-center rounded-full bg-[var(--rz-surface)] shadow-sm ${wishlisted ? "text-[var(--rz-orange)]" : "text-[var(--rz-muted)]"}`}>{wishlisted ? "♥" : "♡"}</button>}
      <button aria-label={`Add ${p.name} to bag`} disabled={(!p.isSynthetic && !p.stock) || cartPending} onClick={() => onAddToCart(p.id)} className="absolute bottom-3 right-3 grid min-h-11 min-w-11 place-items-center rounded-full bg-[var(--rz-surface)] text-[var(--rz-green)] shadow-sm focus-visible:ring-2 disabled:bg-[var(--rz-border)]"><Icon name="plus" /></button>
    </div>
    <div className={`min-w-0 px-1 pt-3 ${listMode ? "flex-1" : ""}`}>
      <p className="text-xs text-[var(--rz-muted)]">{p.category} · {p.kind}</p>
      <div className="flex items-start justify-between gap-2"><button onClick={() => onOpen(p)} className="min-h-11 text-left text-base font-semibold tracking-tight">{p.name}</button><strong className="pt-3 text-sm">{money(p.priceCents)}</strong></div>
      <p className="min-h-10 text-sm leading-5 text-[var(--rz-muted)]">{Object.values(p.specs).slice(0, 2).join(" · ")}</p>
      {reason && <div className="my-3 rounded-lg bg-[var(--rz-green-soft)] p-3 text-sm text-[var(--rz-green)]"><span className="font-semibold">Why it fits</span><p className="mt-1">{p.strengths[0]}</p></div>}
      <div className="mt-2 flex items-center justify-between border-t border-[var(--rz-border)] pt-1 text-xs"><span className={p.isSynthetic ? "text-[var(--rz-muted)]" : p.stock ? "text-[var(--rz-success)]" : "text-[var(--rz-muted)]"}>{p.isSynthetic ? "Availability not verified" : p.stock ? "● In stock" : "Out of stock"}</span><button aria-pressed={selected} onClick={() => onCompare(p.id)} className={`flex min-h-11 items-center gap-2 text-xs ${selected ? "text-[var(--rz-orange)]" : "text-[var(--rz-muted)]"}`}><Icon name="compare" size={15} />{selected ? "Selected" : "Compare"}</button></div>
    </div>
  </article>
}
export default function Storefront({ bundles, rules, onAddBundle, products, cartCount, cartPending, onAddToCart, onOpenCart, onSignIn, onOpenAI, themeMode, onSetTheme, selectedCompareIds, onToggleCompare, customerOrders, onReorder, onRequestReturn, missionPanel, onUseInPlan, watchedIds = [], onToggleWatch }: Props) {
  const [filters, setFilters, filtersHydrated] = usePersistedState<StorefrontFilters>("storefront", {
    category: "All", query: "", brand: "All", maxPrice: 2500, stockOnly: false, sortBy: "featured",
  }, isStorefrontFilters)
  const [view, setView] = useState<StorefrontState["view"]>("Discover")
  const { category, query, brand, maxPrice, stockOnly, sortBy = "featured" } = filters
  const updateFilters = (patch: Partial<StorefrontState>) => {
    if (patch.view) setView(patch.view)
    const filterPatch = Object.fromEntries(Object.entries(patch).filter(([key]) => key !== "view")) as Partial<StorefrontFilters>
    setFilters(current => ({ ...current, ...filterPatch }))
  }
  const [detail, setDetail] = useState<PublicProduct | null>(null)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [compareOpen, setCompareOpen] = useState(false)
  const [wishlistIds, setWishlistIds] = usePersistedState<string[]>("wishlist", [], isStringArray)
  const [ownedIds, setOwnedIds] = usePersistedState<string[]>("mySetup", [], isStringArray)
  const toggleOwned = (id: string) => setOwnedIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  const [addresses, setAddresses] = usePersistedState<CustomerAddress[]>("customerAddresses", [], isCustomerAddresses)
  const [customerProfileName, setCustomerProfileName] = usePersistedState<string>("customerProfileName", "", value => typeof value === "string")
  const [customerProfileContact, setCustomerProfileContact] = usePersistedState<string>("customerProfileContact", "", value => typeof value === "string")
  const [customerBudget, setCustomerBudget] = usePersistedState<string>("customerBudget", "", value => typeof value === "string")
  const [preferredBrands, setPreferredBrands] = usePersistedState<string[]>("customerPreferredBrands", [], isStringArray)
  const [preferredCategories, setPreferredCategories] = usePersistedState<string[]>("customerPreferredCategories", [], isStringArray)
  const [addressDraft, setAddressDraft] = useState({ label: "Home", recipient: "", address: "", city: "", postalCode: "" })
  const [quoteOpen, setQuoteOpen] = useState(false)
  const [quoteName, setQuoteName] = useState("")
  const [quoteContact, setQuoteContact] = useState("")
  const [quoteNotes, setQuoteNotes] = useState("")
  const [quoteProductIds, setQuoteProductIds] = useState<string[]>([])
  const [quoteQuantities, setQuoteQuantities] = useState<Record<string, number>>({})
  const [quoteNotice, setQuoteNotice] = useState("")
  const [returnOrder, setReturnOrder] = useState<CustomerPreviewOrder | null>(null)
  const [returnReason, setReturnReason] = useState("Changed my mind")
  const [returnProductIds, setReturnProductIds] = useState<string[]>([])
  const [recentlyViewedIds, setRecentlyViewedIds] = usePersistedState<string[]>("recentlyViewed", [], isStringArray)
  const [assistantEnabled, setAssistantEnabled] = usePersistedState<boolean>("assistantEnabled", true, isBoolean)
  const [notificationsEnabled, setNotificationsEnabled] = usePersistedState<boolean>("notificationsEnabled", true, isBoolean)
  const [reducedMotion, setReducedMotion] = usePersistedState<boolean>("reducedMotion", false, isBoolean)
  const [density, setDensity] = usePersistedState<"comfortable" | "compact">("density", "comfortable", isDensity)
  const [headerSearch, setHeaderSearch] = useState("")
  const [recentSearches, setRecentSearches] = usePersistedState<string[]>("recentSearches", [], isStringArray)
  const [searchOpen, setSearchOpen] = useState(false)
  const [shopMenuOpen, setShopMenuOpen] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [heroIndex, setHeroIndex] = useState(0)
  const [assistantGoal, setAssistantGoal] = useState("Video calls")
  const [assistantBudget, setAssistantBudget] = useState("100")
  const [assistantPriority, setAssistantPriority] = useState<"Saver" | "Balanced" | "Pro">("Balanced")
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteQuery, setPaletteQuery] = useState("")
  const [specKey, setSpecKey] = useState("All")
  const [specValue, setSpecValue] = useState("All")
  const [listMode, setListMode] = useState(false)
  const [page, setPage] = useState({ key: "", count: 24 })
  const previousRoute = useRef("/")
  const categoryRail = useRef<HTMLDivElement>(null)
  const shopMenuTriggerRef = useRef<HTMLButtonElement>(null)
  const shopMenuPanelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const openProduct = (event: Event) => {
      const id = (event as CustomEvent<string>).detail
      const product = products.find(item => item.id === id)
      if (product) setDetail(product)
    }
    const openCompare = () => setCompareOpen(true)
    window.addEventListener("rezalee:open-product", openProduct)
    window.addEventListener("rezalee:open-compare", openCompare)
    return () => {
      window.removeEventListener("rezalee:open-product", openProduct)
      window.removeEventListener("rezalee:open-compare", openCompare)
    }
  }, [products])
  const syncRoute = useCallback(() => {
    const route = resolveRezaleeRoute(window.location.pathname, window.location.search)
    setShopMenuOpen(false)
    if (route.type === "store") {
      setView(route.view)
      setFilters(current => route.view === "Discover"
        ? { ...current, category: "All", query: "", brand: "All", maxPrice: 2500, stockOnly: false, sortBy: "featured" }
        : { ...current, category: route.category, query: route.query ?? "", ...(route.maxPrice !== undefined ? { maxPrice: route.maxPrice } : {}) })
      if (route.view === "Discover") { setSpecKey("All"); setSpecValue("All") }
      setDetail(null); setCompareOpen(false); setAccountOpen(false); return
    }
    if (route.type === "compare") { setCompareOpen(true); setDetail(null); setAccountOpen(false); return }
    if (route.type === "account") { setAccountOpen(true); setDetail(null); setCompareOpen(false); return }
    if (route.type === "product") {
      const product = products.find(item => item.id === route.productId)
      if (product) setDetail(product)
      setCompareOpen(false); setAccountOpen(false); return
    }
  }, [products, setFilters])
  useEffect(() => {
    if (!filtersHydrated) return
    queueMicrotask(syncRoute)
    window.addEventListener("popstate", syncRoute)
    return () => window.removeEventListener("popstate", syncRoute)
  }, [syncRoute, filtersHydrated])

  useEffect(() => {
    const onSlash = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable], [role=dialog]")) return
      event.preventDefault()
      document.querySelector<HTMLInputElement>('input[aria-label="Search products and categories"]')?.focus()
    }
    window.addEventListener("keydown", onSlash)
    return () => window.removeEventListener("keydown", onSlash)
  }, [])

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (!(target instanceof Element && target.closest("form"))) setSearchOpen(false)
      if (shopMenuTriggerRef.current?.contains(target) || shopMenuPanelRef.current?.contains(target)) return
      setShopMenuOpen(false)
    }
    document.addEventListener("pointerdown", onPointerDown)
    return () => document.removeEventListener("pointerdown", onPointerDown)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setPaletteOpen(true) }
      if (event.key === "Escape") { setPaletteOpen(false); setAssistantOpen(false); setShopMenuOpen(false) }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = String(reducedMotion)
    document.documentElement.dataset.density = density
  }, [reducedMotion, density])

  useEffect(() => {
    const selected = categoryRail.current?.querySelector<HTMLElement>(`[data-category="${CSS.escape(category)}"]`)
    selected?.scrollIntoView({ block: "nearest", inline: "center", behavior: reducedMotion ? "auto" : "smooth" })
  }, [category, reducedMotion])

  const pushRoute = (href: string) => {
    const current = window.location.pathname
    if (!current.startsWith("/product/") && current !== "/compare" && current !== "/account") previousRoute.current = current + window.location.search
    window.history.pushState({ __rezalee: true }, "", href)
    syncRoute()
  }
  const openProduct = (product: PublicProduct) => {
    trackEvent({ type: "view", productId: product.id })
    setRecentlyViewedIds(current => [product.id, ...current.filter(id => id !== product.id)].slice(0, 12))
    pushRoute(`/product/${encodeURIComponent(product.id)}`); setDetail(product)
  }
  const toggleWishlist = (id: string) => setWishlistIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  const exportLocalData = () => {
    try {
      const entries = Object.entries(window.localStorage).filter(([key]) => key.startsWith("rezlee.ui.v1.") || key.startsWith("rezalee.data.v1."))
      const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), data: Object.fromEntries(entries) }, null, 2)], { type: "application/json" })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url; anchor.download = "rezalee-local-data.json"; anchor.click(); URL.revokeObjectURL(url)
    } catch { setSelectionNote("Local data export is unavailable in this browser session.") }
  }
  const deleteLocalData = () => {
    if (!window.confirm("Delete all Rezalee shopping preferences, saved products, assistant conversations and local events from this browser? This cannot be undone.")) return
    try {
      for (const key of Object.keys(window.localStorage)) if (key.startsWith("rezlee.ui.v1.") || key.startsWith("rezalee.data.v1.")) window.localStorage.removeItem(key)
      window.location.reload()
    } catch { setSelectionNote("Local data could not be cleared by this browser.") }
  }
  const submitSearch = (value = headerSearch) => {
    const raw = value.trim()
    if (!raw) return
    const priceMatch = raw.match(/\bunder\s+\$?(\d+(?:\.\d{1,2})?)\b/i)
    const term = priceMatch ? raw.replace(/\bunder\s+\$?\d+(?:\.\d{1,2})?\b/i, "").trim() : raw
    const maxPriceValue = priceMatch ? Math.max(1, Number(priceMatch[1])) : 2500
    const url = new URLSearchParams({ query: term })
    if (priceMatch) url.set("maxPrice", String(maxPriceValue))
    setHeaderSearch(raw); setSearchOpen(false); setRecentSearches(current => [raw, ...current.filter(item => item.toLowerCase() !== raw.toLowerCase())].slice(0, 6)); trackEvent({ type: "search", query: raw }); updateFilters({ query: term, category: "All", view: "Explore", maxPrice: maxPriceValue }); pushRoute(`/shop?${url.toString()}`)
  }
  const autocompleteQuery = headerSearch.replace(/\bunder\s+\$?\d+(?:\.\d{1,2})?\b/i, "").trim()
  const headerMatches = autocompleteQuery ? products.filter(product => `${product.name} ${product.brand} ${product.kind} ${product.category}`.toLowerCase().includes(autocompleteQuery.toLowerCase())).slice(0, 5) : []
  const categoryMatches = autocompleteQuery ? categories.filter(item => item.toLowerCase().includes(autocompleteQuery.toLowerCase())).slice(0, 4) : []
  const heroSlides = [
    { product: products.find(product => product.kind === "Headphones"), label: "THE FOCUS EDIT", title: "Find your focus. Keep your world.", note: "Headphones chosen around your priorities." },
    { product: products.find(product => product.category === "Computing & Workspace"), label: "THE WORKSPACE EDIT", title: "Make room for better work.", note: "Build a desk setup around the way you work." },
    { product: products.find(product => product.category === "Mobile & Power"), label: "THE ON-THE-GO EDIT", title: "Stay ready wherever you go.", note: "Portable tech with clearer trade-offs." },
  ].filter((slide): slide is { product: MerchantProduct; label: string; title: string; note: string } => Boolean(slide.product))
  const heroSlide = heroSlides[heroIndex % Math.max(1, heroSlides.length)]
  const assistantCandidates = products.filter(product => {
    const goal = assistantGoal.toLowerCase()
    const relevant = goal === "video calls" ? ["Webcams", "Headphones", "Microphones"].includes(product.kind)
      : goal === "work setup" ? product.category === "Computing & Workspace"
      : goal === "travel" ? ["Travel & Portable Tech", "Mobile & Power"].includes(product.category)
      : goal === "gaming" ? /gaming|headset|keyboard|mouse|monitor/i.test(`${product.name} ${product.kind}`)
      : true
    const budget = Number(assistantBudget) * 100
    return relevant && (!assistantBudget || product.priceCents <= budget) && (product.isSynthetic || product.stock > 0)
  })
  const assistantMedianPrice = [...assistantCandidates].sort((a, b) => a.priceCents - b.priceCents)[Math.floor(assistantCandidates.length / 2)]?.priceCents ?? 0
  const assistantMatches = [...assistantCandidates].sort((a, b) => assistantPriority === "Saver" ? a.priceCents - b.priceCents : assistantPriority === "Pro" ? Object.keys(b.specs).length - Object.keys(a.specs).length || b.priceCents - a.priceCents : Math.abs(a.priceCents - assistantMedianPrice) - Math.abs(b.priceCents - assistantMedianPrice)).slice(0, 3)
  const closeProduct = () => {
    if (window.history.state?.__rezalee) window.history.back()
    else { window.history.replaceState(null, "", previousRoute.current || "/"); syncRoute() }
  }
  const openCompare = () => { pushRoute("/compare"); setCompareOpen(true) }
  const closeCompare = () => {
    if (window.history.state?.__rezalee) window.history.back()
    else { window.history.replaceState(null, "", previousRoute.current || "/"); syncRoute() }
  }
  const [request, setRequest] = useState("")
  const [selectionNote, setSelectionNote] = useState("")
  const selected = selectedCompareIds
  const compare = (id: string) => {
    const p = products.find(p => p.id === id)
    if (!p) { setSelectionNote("This product is no longer available in the current catalog."); return }
    if (selected.includes(id)) { onToggleCompare(id); setSelectionNote(""); return }
    if (selected.length === 4) { setSelectionNote("You can compare up to four products at a time."); return }
    setSelectionNote(""); onToggleCompare(id); trackEvent({ type: "compare", productId: id })
  }
  const facetProducts = products.filter(product => category === "All" || product.category === category)
  const facetKeys = Array.from(new Set(facetProducts.flatMap(product => Object.keys(product.specs))))
  const facetValues = specKey === "All" ? [] : Array.from(new Set(facetProducts.map(product => product.specs[specKey]).filter((value): value is string => Boolean(value))))
  const hasLiveInventory = products.some(product => !product.isSynthetic)
  useEffect(() => {
    const page = detail ? detail.name : accountOpen ? "Your account" : view === "Explore" ? (category === "All" ? "Shop" : category) : view === "Build a bundle" ? "Bundles" : "Discover"
    document.title = `${page} · Rezalee`
  }, [detail, accountOpen, view, category])
  const shopperPreferences = { brands: preferredBrands, categories: preferredCategories, budgetCents: Number(customerBudget) > 0 ? Math.round(Number(customerBudget) * 100) : undefined }
  const matching = products.filter(p => (category === "All" || p.category === category) && (brand === "All" || p.brand === brand) && `${p.name} ${p.brand} ${p.kind} ${p.category}`.toLowerCase().includes(query.toLowerCase()) && p.priceCents <= maxPrice * 100 && (!stockOnly || p.isSynthetic || p.stock > 0) && (specKey === "All" || specValue === "All" || p.specs[specKey] === specValue)).sort((a, b) => sortBy === "price-asc" ? a.priceCents - b.priceCents : sortBy === "price-desc" ? b.priceCents - a.priceCents : sortBy === "name" ? a.name.localeCompare(b.name) : products.indexOf(a) - products.indexOf(b))
  const filtered = sortBy === "featured" ? rankByPreferences(matching, shopperPreferences) : matching
  const preferenceRanked = sortBy === "featured" && hasPreferences(shopperPreferences) && filtered.some(product => preferenceMatches(product, shopperPreferences).length)
  const pageKey = JSON.stringify([category, brand, query, maxPrice, stockOnly, sortBy, specKey, specValue])
  const visibleCount = page.key === pageKey ? page.count : 24
  const appliedFilters = activeFilters({ query, category, brand, maxPrice, stockOnly, specKey, specValue })
  const clearFilters = () => { updateFilters({ query: "", category: "All", brand: "All", maxPrice: DEFAULT_MAX_PRICE, stockOnly: false }); setSpecKey("All"); setSpecValue("All") }
  const removeFilter = (id: FilterId) => {
    if (id === "spec") { setSpecKey("All"); setSpecValue("All"); return }
    updateFilters(id === "query" ? { query: "" } : id === "category" ? { category: "All" } : id === "brand" ? { brand: "All" } : id === "maxPrice" ? { maxPrice: DEFAULT_MAX_PRICE } : { stockOnly: false })
  }
  const handleAddBundle = async (proposal: Proposal) => await onAddBundle(proposal)
  useEffect(() => { if (view === "Explore" && query.trim() && filtered.length === 0) trackEvent({ type: "no_result", query }) }, [view, query, filtered.length])
  const card = (p: PublicProduct, reason = false) => <ProductCard key={p.id} product={p} selected={selected.includes(p.id)} onAddToCart={onAddToCart} onCompare={compare} onOpen={openProduct} reason={reason} cartPending={cartPending} wishlisted={wishlistIds.includes(p.id)} onToggleWishlist={toggleWishlist} listMode={view === "Explore" && listMode} />
  const navigate = (v: StorefrontState["view"]) => {
    const href = routeForStoreView(v)
    pushRoute(href); setView(v); if (v === "Discover") updateFilters({ category: "All", query: "", brand: "All", maxPrice: 2500, stockOnly: false, sortBy: "featured" }); window.scrollTo({ top: 0, behavior: "instant" })
  }
  const browse = (c: string) => { pushRoute(c === "All" ? "/shop" : `/shop?category=${encodeURIComponent(c)}`); setView("Explore"); updateFilters({ category: c, query: "" }); window.scrollTo({ top: 0 }) }
  return <>
    <header className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-5 py-5 md:px-12">
      <button onClick={() => navigate("Discover")} aria-label="Rezalee home" className="min-h-11"><Wordmark /></button>
      <nav aria-label="Store" className="order-3 flex w-full gap-5 overflow-x-auto md:order-none md:w-auto"><button onClick={() => navigate("Discover")} aria-current={view === "Discover" ? "page" : undefined} className={`min-h-11 shrink-0 text-sm ${view === "Discover" ? "font-semibold text-[var(--rz-orange)]" : "text-[var(--rz-muted)]"}`}>Discover</button><button ref={shopMenuTriggerRef} onClick={() => setShopMenuOpen(value => !value)} aria-expanded={shopMenuOpen} className={`min-h-11 shrink-0 text-sm ${view === "Explore" ? "font-semibold text-[var(--rz-orange)]" : "text-[var(--rz-muted)]"}`}>Shop⌄</button><button onClick={() => navigate("Build a bundle")} aria-current={view === "Build a bundle" ? "page" : undefined} className={`min-h-11 shrink-0 text-sm ${view === "Build a bundle" ? "font-semibold text-[var(--rz-orange)]" : "text-[var(--rz-muted)]"}`}>Bundles</button></nav>
      <form onSubmit={event => { event.preventDefault(); submitSearch() }} className="relative order-4 flex w-full min-w-0 flex-1 items-center md:order-none md:w-auto md:max-w-[320px]"><Icon name="search" size={17}/><input aria-label="Search products and categories" value={headerSearch} onFocus={() => setSearchOpen(true)} onChange={event => { setHeaderSearch(event.target.value); setSearchOpen(true) }} onKeyDown={event => { if (event.key === "Escape") setSearchOpen(false) }} placeholder="Search products…  ( / )" className="min-h-10 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none"/><button type="submit" className="min-h-9 rounded-lg px-2 text-xs font-semibold text-[var(--rz-orange)]">Search</button>{searchOpen && (headerSearch.trim() || recentSearches.length > 0) && <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[65vh] overflow-y-auto rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-2 shadow-xl">{headerMatches.map(product => <button key={product.id} type="button" onClick={() => { setSearchOpen(false); setHeaderSearch(product.name); openProduct(product) }} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-xs hover:bg-[var(--rz-soft)]"><Photo src={product.imageUrl} alt="" fallbackSrc={productFallback(product.category)} className="h-9 w-9 rounded-md"/><span className="min-w-0 flex-1 truncate">{product.name}<span className="block text-[10px] text-[var(--rz-muted)]">{product.category}</span></span></button>)}{categoryMatches.map(categoryName => <button key={categoryName} type="button" onClick={() => { setSearchOpen(false); setHeaderSearch(categoryName); browse(categoryName) }} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-xs hover:bg-[var(--rz-soft)]"><Icon name="grid" size={15}/>{categoryName}<span className="ml-auto text-[10px] text-[var(--rz-muted)]">Category</span></button>)}{!headerSearch.trim() && recentSearches.length > 0 && <div className="border-t border-[var(--rz-border)] pt-2"><p className="px-2 py-1 text-[10px] uppercase tracking-wider text-[var(--rz-muted)]">Recent searches</p>{recentSearches.map(term => <button key={term} type="button" onClick={() => submitSearch(term)} className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-xs hover:bg-[var(--rz-soft)]"><Icon name="search" size={13}/>{term}</button>)}</div>}{headerSearch.trim() && <button type="button" onClick={() => { setSearchOpen(false); onOpenAI(`Help me find ${headerSearch.trim()} from the catalog.`) }} className="min-h-10 w-full rounded-lg px-2 text-left text-xs font-semibold text-[var(--rz-orange)]">Ask AI about “{headerSearch.trim()}” →</button>}</div>}</form>
      <div className="flex items-center gap-2"><button type="button" onClick={() => { setQuoteProductIds([]); setQuoteOpen(true) }} className="hidden min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-xs font-medium sm:inline-flex">Request a quote</button><button type="button" onClick={() => onOpenAI()} className="min-h-11 rounded-lg bg-[var(--rz-orange-action)] px-4 text-sm font-semibold text-[var(--rz-bg)]">AI Mode</button><button type="button" onClick={() => onSetTheme(themeMode === "dark" ? "light" : "dark")} aria-label={themeMode === "dark" ? "Switch to light theme" : "Switch to dark theme"} title={themeMode === "dark" ? "Light theme" : "Dark theme"} className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] text-lg">{themeMode === "dark" ? "☀" : "☾"}</button><button aria-label={`Wishlist, ${wishlistIds.length} items`} onClick={() => { pushRoute("/account"); setAccountOpen(true) }} className="relative grid min-h-11 min-w-11 place-items-center rounded-lg border border-[var(--rz-border)] text-[var(--rz-orange)]">♡{wishlistIds.length > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-[var(--rz-orange)] px-1.5 text-[10px] text-[var(--rz-bg)]">{wishlistIds.length}</span>}</button><button aria-label="Account" onClick={() => { pushRoute("/account"); setAccountOpen(true) }} className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-[var(--rz-border)]"><Icon name="user" size={17} /></button><button aria-label="Merchant workspace" onClick={onSignIn} className="hidden min-h-11 items-center gap-2 rounded-lg border border-[var(--rz-border)] px-4 text-sm lg:flex"><Icon name="grid" size={16} />Sell</button><button onClick={onOpenCart} aria-label={`Shopping bag, ${cartCount} items`} className="flex min-h-11 items-center gap-2 rounded-lg px-2"><Icon name="bag" /><span className="text-sm">{cartCount}</span></button></div>
    </header>
    {shopMenuOpen && <div ref={shopMenuPanelRef} className="absolute left-0 right-0 z-40 border-y border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 shadow-xl"><div className="mx-auto grid max-w-[1300px] grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{categories.map(categoryName => { const product = products.find(item => item.category === categoryName); return <button key={categoryName} onClick={() => { setShopMenuOpen(false); browse(categoryName) }} className="flex items-center gap-2 rounded-xl p-2 text-left hover:bg-[var(--rz-soft)]">{product && <Photo src={product.imageUrl} alt="" fallbackSrc={productFallback(product.category)} className="h-12 w-12 rounded-lg"/>}<span className="text-xs font-medium">{categoryName}<span className="mt-1 block text-[10px] text-[var(--rz-muted)]">{products.filter(item => item.category === categoryName).length} products</span></span></button>})}</div></div>}
    {view === "Explore" && !accountOpen && <div className="border-y border-[var(--rz-border)] bg-[var(--rz-surface)]"><div className="mx-auto flex max-w-[1500px] items-center gap-1 px-2 md:px-8"><button type="button" aria-label="Scroll categories left" onClick={() => categoryRail.current?.scrollBy({ left: -320, behavior: reducedMotion ? "auto" : "smooth" })} className="grid min-h-10 min-w-9 shrink-0 place-items-center rounded-lg text-[var(--rz-muted)] hover:bg-[var(--rz-soft)]">‹</button><div ref={categoryRail} className="rz-scrollbar-hidden flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-1">{categories.map((c, i) => <button key={c} data-category={c} onClick={() => browse(c)} aria-current={category === c && view === "Explore" ? "page" : undefined} className={`min-h-11 shrink-0 rounded-full px-3 text-xs transition ${category === c && view === "Explore" ? "bg-[var(--rz-green-soft)] font-semibold text-[var(--rz-green)]" : "text-[var(--rz-muted)] hover:bg-[var(--rz-soft)]"}`}><span aria-hidden="true">{["◉", "↯", "⌘", "⌂", "↗", "◎", "▣", "◌", "⌁", "▣", "▤", "▥"][i]}</span> <span className="ml-1">{c}</span></button>)}</div><button type="button" aria-label="Scroll categories right" onClick={() => categoryRail.current?.scrollBy({ left: 320, behavior: reducedMotion ? "auto" : "smooth" })} className="grid min-h-10 min-w-9 shrink-0 place-items-center rounded-lg text-[var(--rz-muted)] hover:bg-[var(--rz-soft)]">›</button></div></div>}
    {view === "Discover" && <>
      <main className="mx-auto max-w-[1440px] px-5 pt-8 md:px-12 md:pt-10">
        {missionPanel}
        <section className="grid gap-5 lg:grid-cols-[1.18fr_1fr]">
          <div className="relative overflow-hidden rounded-[24px] border border-[var(--rz-border)] rz-sunset-hero p-6 md:p-10">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[.13em] text-[var(--rz-muted)]"><span className="h-2 w-2 rounded-full bg-[var(--rz-green)]" />Your needs. Connected to the right tech.</div>
            <h1 className="mb-5 mt-7 font-display text-[45px] font-medium leading-[1.07] tracking-[-.06em] md:text-[66px]">Less searching.<br />More <span className="text-[var(--rz-orange-action)]">knowing.</span></h1>
            <p className="max-w-md text-base leading-7 text-[var(--rz-muted)]">Meet your next upgrade with clarity. Discover, compare, and connect the tech that actually fits your life.</p>
            <form onSubmit={e => { e.preventDefault(); onOpenAI(request.trim()); setRequest("") }} className="mt-8 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-3 shadow-xl shadow-[var(--rz-muted)]/10">
              <label htmlFor="shopping-request" className="flex items-center gap-2 px-2 text-xs font-medium text-[var(--rz-muted)]"><Icon name="spark" size={16} /> Rezalee Advisor</label>
              <textarea id="shopping-request" aria-label="Shopping requirements" value={request} onChange={e => setRequest(e.target.value)} placeholder="Tell us what you need, not just a product name…" className="mt-2 min-h-16 w-full resize-none bg-transparent px-2 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[var(--rz-orange-action)]" />
              <div className="flex flex-wrap items-center justify-between gap-2"><span className="px-2 text-xs text-[var(--rz-muted)]">Your budget. Your priorities. Clear answers.</span><Button disabled={!request.trim()} className="min-w-11 px-3" aria-label="Find my match"><Icon name="arrow" size={18} /></Button></div>
            </form>
            <div className="mt-4 flex flex-wrap gap-2">{ADVISOR_PROMPTS.map((p, i) => <button key={p} onClick={() => { onOpenAI(p); setRequest("") }} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-xs text-[var(--rz-muted)]">{["◉", "⌘", "▣"][i]} {p} ↗</button>)}</div>
          </div>
          <div className="relative isolate min-h-[300px] overflow-hidden rounded-[24px] bg-[var(--rz-surface)] text-white">
            <Photo src={heroSlide?.product.imageUrl || heroImage} alt={heroSlide ? `${heroSlide.product.name}, representative product photography` : "Rezalee featured product"} fallbackSrc={heroSlide ? productFallback(heroSlide.product.category) : undefined} className="rz-image-zoom absolute inset-0 -z-20 h-full w-full" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
            <div className="absolute left-6 right-6 top-6 flex justify-between"><span className="rounded-full border border-white/40 bg-black/40 px-3 py-2 text-xs backdrop-blur-md">{heroSlide?.label ?? "THE REZALEE EDIT"}</span><div className="flex gap-2"><button aria-label="Previous featured collection" onClick={() => setHeroIndex(index => (index + heroSlides.length - 1) % heroSlides.length)} className="grid h-10 w-10 place-items-center rounded-full bg-black/40 text-white backdrop-blur-md">‹</button><button aria-label="Next featured collection" onClick={() => setHeroIndex(index => (index + 1) % heroSlides.length)} className="grid h-10 w-10 place-items-center rounded-full bg-black/40 text-white backdrop-blur-md">›</button></div></div>
            <div className="absolute bottom-7 left-7 right-7"><p className="mb-2 text-xs tracking-[.18em]">EXPLORE THE COLLECTION</p><h2 className="max-w-lg font-display text-4xl leading-tight tracking-tight">{heroSlide?.title ?? "Discover what fits."}</h2><div className="mt-5 flex items-center justify-between gap-3"><span className="text-sm text-white">{heroSlide?.note ?? "Explore the catalog."}</span><button onClick={() => heroSlide ? browse(heroSlide.product.category) : navigate("Explore")} aria-label="Explore featured collection" className="grid min-h-11 min-w-11 place-items-center rounded-full bg-[var(--rz-surface)] text-black"><Icon name="arrow" /></button></div></div>
          </div>
        </section>
        <section className="pb-9"><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="mb-1 text-xs uppercase tracking-[.17em] text-[var(--rz-muted)]">Start with the catalog</p><h2 className="font-display text-2xl font-medium tracking-tight">A considered first look.</h2></div><button onClick={() => navigate("Explore")} className="min-h-10 text-xs">Shop all products ↗</button></div><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{products.slice(0, 4).map(product => card(product))}</div></section>
        <div className="my-7 grid grid-cols-2 gap-4 border-b border-[var(--rz-border)] pb-7 md:grid-cols-4">{[
          ["compare", "Compare what matters", "Real differences. Clear trade-offs."],
          ["shield", "Check before you connect", "Compatibility, not assumptions."],
          ["inventory", "Better together", "Build a setup, not just a basket."],
          ["spark", "Intelligence with evidence", "Illustrative specs. Transparent reasoning."],
        ].map(([icon, title, text]) => <div key={title} className="flex gap-3"><span className="mt-1 text-[var(--rz-orange-action)]"><Icon name={icon as "compare"} size={21} /></span><div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">{text}</p></div></div>)}</div>
        <section className="pb-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="mb-2 text-xs font-medium uppercase tracking-[.17em] text-[var(--rz-muted)]">Explore with intention</p><h2 className="font-display text-3xl font-medium tracking-tight">Your world. Better connected.</h2></div><button onClick={() => navigate("Explore")} className="flex min-h-11 items-center gap-2 text-sm">Explore all categories <Icon name="arrow" size={17} /></button></div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">{categories.map((c, i) => {
            const p = products.find(p => p.category === c)
            return <button key={c} onClick={() => browse(c)} className="group overflow-hidden rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-2 text-left transition hover:border-[var(--rz-orange)]">{p ? <Photo src={p.imageUrl} alt={c} fallbackSrc={productFallback(p.category)} className="aspect-[1.5] w-full rounded-lg" /> : <div className="grid aspect-[1.5] place-items-center rounded-lg bg-[var(--rz-green-soft)] text-xs text-[var(--rz-muted)]">No catalog image</div>}<p className="flex min-h-14 items-center justify-between gap-1 px-1 text-xs font-medium">{c}<span className="text-[var(--rz-muted)]">{products.filter(item => item.category === c).length} · ↗</span></p><span className="sr-only">Browse category {i + 1}</span></button>
          })}</div>
        </section>

        <section className="pb-10"><div className="mb-5"><p className="text-xs uppercase tracking-[.17em] text-[var(--rz-muted)]">Shop by goal</p><h2 className="mt-2 font-display text-2xl">Start with what you want to do.</h2></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[{title:"Home office for video calls",detail:"Clear calls, comfortable desk setup",prompt:"Build a home office setup for video calls. Prioritize call quality, comfort and compatibility."},{title:"Travel light",detail:"Portable tech for work on the move",prompt:"Build a lightweight travel tech setup. Prioritize portability, battery life and a practical budget."},{title:"Creator workspace",detail:"Capture, audio and desk essentials",prompt:"Build a creator workspace. Prioritize audio capture, camera accessories and compatibility."},{title:"Everyday gaming",detail:"Comfortable audio and responsive input",prompt:"Build an everyday gaming setup. Prioritize comfort, responsiveness and value."}].map(goal=><button key={goal.title} onClick={()=>onOpenAI(goal.prompt)} className="group min-h-32 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 text-left transition hover:-translate-y-0.5 hover:border-[var(--rz-orange)]"><span className="text-xs font-semibold text-[var(--rz-orange)]">GOAL-BASED SETUP</span><strong className="mt-3 block text-sm">{goal.title}</strong><span className="mt-2 block text-xs text-[var(--rz-muted)]">{goal.detail}</span></button>)}</div></section>

        <section className="space-y-12 pb-12">
          {[
            ...(recentlyViewedIds.length ? [{ title: "Recently viewed", note: "Pick up where you left off", items: recentlyViewedIds.map(id => products.find(product => product.id === id)).filter((product): product is MerchantProduct => Boolean(product)).slice(0, 8) }, { title: "Because you looked at…", note: "Complementary catalog picks related to your recent views", items: products.filter(product => recentlyViewedIds.some(id => products.find(item => item.id === id)?.complementaryWith.includes(product.id))).slice(0, 8) }] : []),
            { title: "Latest additions", note: "Recently added to the catalog", items: products.slice(-8) },
            { title: "Complete your setup", note: "Products with catalog-listed complementary relationships", items: products.filter(product => product.complementaryWith.length > 0).slice(0, 8) },
            { title: "Great under $50", note: "Everyday picks under the listed price threshold", items: products.filter(product => product.priceCents <= 5000).slice(0, 8) },
            { title: "Audio for focus and calls", note: "Headphones, earbuds and desktop sound", items: products.filter(product => product.category === "Audio & Sound").slice(4, 12) },
            { title: "Build a better workspace", note: "Displays, input devices and useful desk accessories", items: products.filter(product => product.category === "Computing & Workspace").slice(0, 8) },
          ].map(shelf => <section key={shelf.title}>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-display text-2xl font-medium tracking-tight">{shelf.title}</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">{shelf.note}</p></div>{shelf.title === "Recently viewed" && <ConfirmButton label="Clear history" confirmLabel="Click again to clear" onConfirm={() => setRecentlyViewedIds([])} />}<button onClick={() => navigate("Explore")} className="min-h-10 text-xs font-medium text-[var(--rz-orange)]">Shop all <Icon name="arrow" size={15}/></button></div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-4">{shelf.items.map(product => card(product))}</div>
          </section>)}
        </section>
      </main>
    </>}
    {view === "Explore" && <main className="mx-auto max-w-[1440px] px-5 py-10 md:px-12">
      <p className="text-xs uppercase tracking-widest text-[var(--rz-orange)]">The connected catalog</p><h1 className="mb-3 mt-3 font-display text-4xl tracking-tight">{category === "All" ? "Good decisions start here." : category}</h1><p className="mb-8 text-sm text-[var(--rz-muted)]">Compare declared specifications, check compatibility and see when details are unavailable.</p>
      <div className="mb-7 grid gap-3 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 md:grid-cols-3 lg:grid-cols-5">
        <input aria-label="Search products" placeholder="Search products or brands" value={query} onChange={e => updateFilters({ query: e.target.value })} className="min-h-11 min-w-0 rounded-lg border border-[var(--rz-border)] px-3 text-sm" />
        <select aria-label="Category" value={category} onChange={e => updateFilters({ category: e.target.value })} className="min-h-11 min-w-0 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm">{["All", ...categories].map(c => <option key={c}>{c}</option>)}</select>
        <select aria-label="Specification field" value={specKey} onChange={e => { setSpecKey(e.target.value); setSpecValue("All") }} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"><option value="All">All specifications</option>{facetKeys.map(key => <option key={key} value={key}>{key}</option>)}</select>
        <select aria-label="Specification value" value={specValue} onChange={e => setSpecValue(e.target.value)} disabled={specKey === "All"} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"><option value="All">Any value</option>{facetValues.map(value => <option key={value} value={value}>{value}</option>)}</select>
        <select aria-label="Brand" value={brand} onChange={e => updateFilters({ brand: e.target.value })} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm">{["All", ...Array.from(new Set(products.map(p => p.brand)))].map(c => <option key={c} value={c}>{c === "All" ? "All brands" : c}</option>)}</select>
        <label className="text-xs text-[var(--rz-muted)]">Up to {money(maxPrice * 100)}<input aria-label="Maximum price" type="range" min="1" max="2500" step="5" value={maxPrice} onChange={e => updateFilters({ maxPrice: +e.target.value })} className="mt-2 block w-full accent-[var(--rz-orange-action)]" /></label>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" disabled={!hasLiveInventory} checked={stockOnly} onChange={e => updateFilters({ stockOnly: e.target.checked })} />{hasLiveInventory ? "In stock only" : "Live stock filter unavailable"}</label>
      </div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--rz-muted)]"><span>{filtered.length} products · Showing {Math.min(visibleCount, filtered.length)} · Compare up to four items</span><div className="flex flex-wrap items-center gap-3"><div className="flex rounded-lg border border-[var(--rz-border)] p-1"><button aria-pressed={!listMode} onClick={() => setListMode(false)} className={`min-h-8 rounded px-2 text-xs ${!listMode ? "bg-[var(--rz-soft)] font-semibold" : ""}`}>Grid</button><button aria-pressed={listMode} onClick={() => setListMode(true)} className={`min-h-8 rounded px-2 text-xs ${listMode ? "bg-[var(--rz-soft)] font-semibold" : ""}`}>List</button></div><label className="flex items-center gap-2 text-xs">Sort by<select aria-label="Sort products" value={sortBy} onChange={event => updateFilters({ sortBy: event.target.value as "featured" | "price-asc" | "price-desc" | "name" })} className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-2 text-xs text-[var(--rz-text)]"><option value="featured">Featured</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="name">Name</option></select></label><button onClick={() => { updateFilters({ query: "", category: "All", brand: "All", maxPrice: 2500, stockOnly: false, sortBy: "featured" }); setSpecKey("All"); setSpecValue("All") }} className="min-h-11 underline">Reset</button></div></div>
      <div className="mb-5 flex flex-wrap gap-2">{query && <button onClick={() => updateFilters({ query: "" })} className="rounded-full bg-[var(--rz-soft)] px-3 py-1.5 text-xs">Search: {query} ×</button>}{category !== "All" && <button onClick={() => updateFilters({ category: "All" })} className="rounded-full bg-[var(--rz-soft)] px-3 py-1.5 text-xs">{category} ×</button>}{brand !== "All" && <button onClick={() => updateFilters({ brand: "All" })} className="rounded-full bg-[var(--rz-soft)] px-3 py-1.5 text-xs">{brand} ×</button>}{specKey !== "All" && <button onClick={() => { setSpecKey("All"); setSpecValue("All") }} className="rounded-full bg-[var(--rz-soft)] px-3 py-1.5 text-xs">{specKey}: {specValue} ×</button>}{stockOnly && <button onClick={() => updateFilters({ stockOnly: false })} className="rounded-full bg-[var(--rz-soft)] px-3 py-1.5 text-xs">In stock ×</button>}{maxPrice < 2500 && <button onClick={() => updateFilters({ maxPrice: 2500 })} className="rounded-full bg-[var(--rz-soft)] px-3 py-1.5 text-xs">Up to {money(maxPrice * 100)} ×</button>}</div>
      <ResultsBar count={filtered.length} total={products.length} filters={appliedFilters} onRemove={removeFilter} onClear={clearFilters} />{preferenceRanked && <p role="status" className="mb-4 rounded-xl bg-[var(--rz-green-soft)] px-4 py-3 text-xs text-[var(--rz-green)]">Sorted for you: products matching your saved brands, categories or budget come first. Nothing is hidden.</p>}{filtered.length ? <><div className={`grid gap-5 ${listMode ? "grid-cols-1" : "grid-cols-2 md:grid-cols-3 lg:grid-cols-4"}`}>{filtered.slice(0, visibleCount).map(p => card(p))}</div>{visibleCount < filtered.length && <div className="mt-8 text-center"><Button className="border border-[var(--rz-border)] bg-[var(--rz-surface)] text-[var(--rz-text)]" onClick={() => setPage({ key: pageKey, count: visibleCount + 24 })}>Load more products</Button><p className="mt-2 text-xs text-[var(--rz-muted)]">Showing {Math.min(visibleCount, filtered.length)} of {filtered.length}</p></div>}</> : <NoResults categories={categories} onClear={clearFilters} onBrowse={browse} onAskAI={() => onOpenAI(query.trim() ? `Help me find ${query.trim()} from the catalog.` : "Help me find a product from the catalog.")} />}
    </main>}

    {view === "Build a bundle" && <main className="py-10">
      <div className="mx-auto max-w-[1440px] px-5 md:px-12">{missionPanel}</div>
      {bundles.length > 0 && <section className="mx-auto mb-8 max-w-[1344px] px-5 md:px-12"><h2 className="font-display text-2xl">Published by the store</h2><div className="mt-4 grid gap-4 md:grid-cols-3">{bundles.map(item => <article key={item.id} className="rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5"><h3 className="font-semibold">{item.name}</h3><ul className="my-3 space-y-1 text-sm text-[var(--rz-muted)]">{item.items.map(line => <li key={line.productId}>{line.qty} × {products.find(product => product.id === line.productId)?.name ?? line.productId}</li>)}</ul><Button disabled={cartPending} onClick={() => void handleAddBundle(item)}>Add bundle to bag</Button></article>)}</div></section>}
      <BundleSection products={products} proposal={bundleSeed} rules={rules} onAddToCart={handleAddBundle} />
      <StarterPacks products={products} onAddSet={handleAddBundle} />
      <GiftFinder products={products} fallback={bundleSeed} onAddProduct={id => onAddToCart(id, false)} onAddSet={handleAddBundle} />
      <MySetupPanel products={products} ownedIds={ownedIds} onToggleOwned={toggleOwned} onOpen={openProduct} />
    </main>}

    {assistantEnabled && <button type="button" onClick={() => setAssistantOpen(value => !value)} aria-expanded={assistantOpen} aria-label="Open Rezalee shopping assistant" className="fixed bottom-5 right-5 z-20 grid h-14 w-14 place-items-center rounded-full bg-[var(--rz-orange-action)] text-xl text-[var(--rz-bg)] shadow-xl">✦</button>}
    {assistantOpen && <aside aria-label="Shopping assistant" className="fixed bottom-24 right-4 z-40 w-[min(92vw,370px)] rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 text-[var(--rz-text)] shadow-2xl"><div className="flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-orange)]">Rezalee assistant</p><h3 className="mt-1 text-lg font-semibold">{detail ? "Need help with this product?" : selected.length > 1 ? "Want to compare your shortlist?" : cartCount > 0 ? "Complete your setup?" : "What are you solving?"}</h3><p className="mt-1 text-[10px] text-[var(--rz-muted)]">{detail ? detail.name : selected.length > 1 ? `${selected.length} products selected` : cartCount > 0 ? `${cartCount} items in your bag` : "Tell us the goal, budget and priority."}</p></div><button aria-label="Close assistant" onClick={() => setAssistantOpen(false)} className="min-h-9 min-w-9 rounded-lg border border-[var(--rz-border)]">×</button></div><div className="mt-4 flex flex-wrap gap-2">{["Video calls", "Work setup", "Travel", "Gaming"].map(goal => <button key={goal} onClick={() => setAssistantGoal(goal)} aria-pressed={assistantGoal === goal} className={`min-h-9 rounded-full border px-3 text-xs ${assistantGoal === goal ? "border-[var(--rz-green)] bg-[var(--rz-green-soft)] text-[var(--rz-green)]" : "border-[var(--rz-border)]"}`}>{goal}</button>)}</div><div className="mt-4 grid grid-cols-2 gap-3"><label className="text-xs">Budget<select value={assistantBudget} onChange={event => setAssistantBudget(event.target.value)} className="mt-2 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2 text-xs"><option value="">Any</option><option value="50">$50</option><option value="100">$100</option><option value="250">$250</option><option value="500">$500</option></select></label><label className="text-xs">Priority<select value={assistantPriority} onChange={event => setAssistantPriority(event.target.value as "Saver" | "Balanced" | "Pro")} className="mt-2 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2 text-xs"><option>Saver</option><option>Balanced</option><option>Pro</option></select></label></div><div className="mt-4 space-y-2">{assistantMatches.length ? assistantMatches.map(product => <div key={product.id} className="flex items-center gap-2 rounded-lg border border-[var(--rz-border)] p-2"><Photo src={product.imageUrl} alt={product.name} fallbackSrc={productFallback(product.category)} className="h-10 w-10 rounded-md"/><span className="min-w-0 flex-1 text-xs">{product.name}<span className="block text-[var(--rz-muted)]">{money(product.priceCents)}</span></span><button onClick={() => { setAssistantOpen(false); openProduct(product) }} className="min-h-8 px-2 text-xs underline">View</button></div>) : <p className="text-xs text-[var(--rz-muted)]">No catalog matches marked available at this budget. Increase it or change the goal.</p>}</div><Button block className="mt-4" onClick={() => { const budgetText = assistantBudget ? ` under $${assistantBudget}` : ""; const context = detail ? ` Keep ${detail.name} in context and check compatible options.` : selected.length > 1 ? ` Consider my selected comparison: ${selected.map(id=>products.find(product=>product.id===id)?.name??id).join(", ")}.` : cartCount > 0 ? ` Review the ${cartCount} items already in my bag before suggesting additions.` : ""; const prompt = `Help me build a ${assistantGoal.toLowerCase()} setup${budgetText}. My priority is ${assistantPriority.toLowerCase()}.${context} Show three options and explain trade-offs.`; setAssistantOpen(false); onOpenAI(prompt) }}>Continue in AI Mode →</Button></aside>}
    {quoteOpen && <Modal title="Request a multi-unit quote" onClose={() => setQuoteOpen(false)}><p className="text-sm leading-6 text-[var(--rz-muted)]">Send a local quote request for multiple units. It will appear in this browser’s Seller → Orders → Quote requests panel; it is not transmitted to a remote merchant account.</p><form className="mt-5 space-y-3" onSubmit={event=>{event.preventDefault();const selected=quoteProductIds.filter(id=>products.some(product=>product.id===id));if(!selected.length)return;const request:LocalQuoteRequest={id:`quote-${Date.now()}`,customerName:quoteName.trim(),contact:quoteContact.trim(),productIds:selected,quantities:Object.fromEntries(selected.map(id=>[id,Math.max(1,Math.min(999,quoteQuantities[id]??2))])),notes:quoteNotes.trim(),status:"submitted",createdAt:new Date().toISOString(),isSynthetic:false};const existing=quoteRequestsRepository.list();quoteRequestsRepository.save([request,...existing]);setQuoteNotice("Quote request saved in this browser. No external seller was notified.");setQuoteOpen(false);setQuoteName("");setQuoteContact("");setQuoteNotes("");setQuoteProductIds([])}}><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs">Name<input required value={quoteName} onChange={event=>setQuoteName(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"/></label><label className="text-xs">Email or phone<input required value={quoteContact} onChange={event=>setQuoteContact(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"/></label></div><label className="block text-xs">Products<select multiple value={quoteProductIds} onChange={event=>setQuoteProductIds(Array.from(event.target.selectedOptions).map(option=>option.value))} className="mt-1 min-h-36 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-2">{products.map(product=><option key={product.id} value={product.id}>{product.name} · {money(product.priceCents)}</option>)}</select><span className="mt-1 block text-[10px] text-[var(--rz-muted)]">Select one or more products. Use Ctrl/Cmd for multiple selections.</span></label>{quoteProductIds.map(id=><label key={id} className="flex items-center justify-between gap-3 text-xs">{products.find(product=>product.id===id)?.name}<input type="number" min="1" max="999" value={quoteQuantities[id]??2} onChange={event=>setQuoteQuantities(current=>({...current,[id]:Number(event.target.value)}))} className="min-h-9 w-20 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2"/></label>)}<label className="block text-xs">Requirements<textarea value={quoteNotes} onChange={event=>setQuoteNotes(event.target.value)} className="mt-1 min-h-20 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3" placeholder="Target delivery window, compatibility needs, etc."/></label><div className="flex justify-end gap-2"><button type="button" onClick={()=>setQuoteOpen(false)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Cancel</button><Button disabled={!quoteName.trim()||!quoteContact.trim()||!quoteProductIds.length}>Save quote request</Button></div></form></Modal>}
    {returnOrder && <Modal title={`Request return · ${returnOrder.id}`} onClose={()=>setReturnOrder(null)}><p className="text-sm text-[var(--rz-muted)]">This is a local preview request only. It does not authorize a refund, return label or carrier booking.</p><label className="mt-4 block text-xs">Items<select multiple value={returnProductIds} onChange={event=>setReturnProductIds(Array.from(event.target.selectedOptions).map(option=>option.value))} className="mt-1 min-h-28 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-2">{returnOrder.items.map(item=><option key={item.productId} value={item.productId}>{item.name} × {item.qty}</option>)}</select></label><label className="mt-4 block text-xs">Reason<select value={returnReason} onChange={event=>setReturnReason(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"><option>Changed my mind</option><option>Arrived damaged</option><option>Wrong item</option><option>Compatibility issue</option><option>Other</option></select></label><div className="mt-5 flex justify-end gap-2"><button onClick={()=>setReturnOrder(null)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Cancel</button><Button disabled={!returnProductIds.length} onClick={()=>{onRequestReturn(returnOrder,returnProductIds,returnReason);setReturnOrder(null)}}>Save local request</Button></div></Modal>}
    {quoteNotice && <div role="status" className="fixed bottom-5 left-5 z-40 max-w-sm rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-3 text-xs shadow-xl">{quoteNotice}<button onClick={()=>setQuoteNotice("")} className="ml-3 underline">Dismiss</button></div>}

    {paletteOpen && <Modal title="Quick actions" onClose={() => setPaletteOpen(false)}><p className="mb-3 text-xs text-[var(--rz-muted)]">Search products or run a store action. Shortcut: Ctrl/Cmd + K.</p><input autoFocus value={paletteQuery} onChange={event => setPaletteQuery(event.target.value)} placeholder="Search or type an action…" className="min-h-12 w-full rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"/><div className="mt-4 grid gap-2 sm:grid-cols-2"><button onClick={() => { setPaletteOpen(false); submitSearch(paletteQuery) }} disabled={!paletteQuery.trim()} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-left text-sm disabled:opacity-40">Search catalog</button><button onClick={() => { setPaletteOpen(false); openCompare() }} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-left text-sm">Compare selected products</button><button onClick={() => { setPaletteOpen(false); onOpenCart() }} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-left text-sm">Show my cart</button><button onClick={() => { setPaletteOpen(false); onSetTheme(themeMode === "dark" ? "light" : "dark") }} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-left text-sm">Toggle theme</button><button onClick={() => { setPaletteOpen(false); onOpenAI(paletteQuery || "Help me choose the right product for my needs.") }} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-left text-sm">Ask AI</button></div><div className="mt-4 space-y-1">{(paletteQuery.trim() ? products.filter(product => `${product.name} ${product.kind} ${product.brand}`.toLowerCase().includes(paletteQuery.toLowerCase())).slice(0, 5) : []).map(product => <button key={product.id} onClick={() => { setPaletteOpen(false); openProduct(product) }} className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-xs hover:bg-[var(--rz-soft)]"><Photo src={product.imageUrl} alt="" className="h-8 w-8 rounded-md"/>{product.name}<span className="ml-auto text-[var(--rz-muted)]">{money(product.priceCents)}</span></button>)}</div></Modal>}

    <footer className="mt-10 border-t border-[var(--rz-border)] bg-[var(--rz-surface)] px-5 py-9 md:px-12"><div className="mx-auto flex max-w-[1344px] flex-wrap items-center justify-between gap-6"><div><Wordmark /><p className="mt-3 text-sm text-[var(--rz-muted)]">Commerce, with intelligence.</p></div><nav aria-label="Footer categories" className="order-last flex w-full flex-wrap gap-x-4 gap-y-1 border-t border-[var(--rz-border)] pt-4">{categories.map(item => <button key={item} type="button" onClick={() => browse(item)} className="min-h-9 text-xs text-[var(--rz-muted)] hover:underline">{item}</button>)}</nav><div className="flex flex-wrap items-center gap-5"><button onClick={() => setAboutOpen(true)} className="min-h-11 text-sm underline">About Rezalee</button><button onClick={onSignIn} className="min-h-11 text-sm underline">Open merchant workspace ↗</button></div></div></footer>
    {(selected.length > 0 || selectionNote) && <div role="status" className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-24px)] max-w-xl -translate-x-1/2 rounded-2xl border border-white/20 bg-[var(--rz-surface-raised)] p-3 text-[var(--rz-text)] shadow-2xl">{selectionNote && <p className="px-2 pb-2 text-sm">{selectionNote}</p>}<CompareChips products={products.filter(product => selected.includes(product.id))} onRemove={onToggleCompare} /><div className="flex flex-wrap items-center justify-between gap-2"><span className="px-2 text-sm">{selected.length}/4 selected · {products.find(p => p.id === selected[0])?.kind || "None"}</span><button className="min-h-11 px-2 text-sm underline" onClick={() => { selected.forEach(onToggleCompare); setSelectionNote("") }}>Clear</button><Button disabled={selected.length < 2} onClick={openCompare}>Compare →</Button></div></div>}
    {compareOpen && <CompareView products={products.filter(p => selected.includes(p.id))} onClose={closeCompare} onAddToCart={id => onAddToCart(id, false)} cartCount={cartCount} onAskAI={() => { closeCompare(); onOpenAI("Compare these selected products. Explain the important differences, compatibility, and trade-offs using only catalog facts.", undefined, { comparedIds: selected, scenario: "comparison" }) }} cartPending={cartPending} />}
    {accountOpen && <Modal title="Your account" onClose={() => { if (window.history.state?.__rezalee) window.history.back(); else { window.history.replaceState(null, "", previousRoute.current || "/"); syncRoute() } }}><p className="text-sm leading-6 text-[var(--rz-muted)]">Your shopping preferences, saved addresses and preview order history are stored on this device. Customer identity and cross-device account sync are not connected.</p><div className="mt-5 grid gap-2 sm:grid-cols-2"><button onClick={() => { setAccountOpen(false); onOpenCart() }} className="min-h-12 rounded-xl border border-[var(--rz-border)] px-4 text-left text-sm">Shopping bag <span className="float-right">{cartCount}</span></button><button onClick={() => { setAccountOpen(false); openCompare() }} className="min-h-12 rounded-xl border border-[var(--rz-border)] px-4 text-left text-sm">Compare list <span className="float-right">{selected.length}</span></button></div><section className="mt-6"><h3 className="text-sm font-semibold">Wishlist · {wishlistIds.length}</h3>{wishlistIds.length ? <div className="mt-3 space-y-2">{wishlistIds.map(id => products.find(product => product.id === id)).filter((product): product is MerchantProduct => Boolean(product)).map(product => <div key={product.id} className="flex items-center gap-3 rounded-lg border border-[var(--rz-border)] p-2"><Photo src={product.imageUrl} alt={product.name} fallbackSrc={productFallback(product.category)} className="h-12 w-12 rounded-md"/><span className="min-w-0 flex-1 text-xs">{product.name}<span className="block text-[var(--rz-muted)]">{money(product.priceCents)}</span></span><button onClick={() => void onAddToCart(product.id, false)} disabled={cartPending || (!product.isSynthetic && product.stock < 1)} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-2 text-xs disabled:opacity-40">Add to bag</button><button onClick={() => toggleWishlist(product.id)} className="min-h-9 px-2 text-xs underline">Remove</button></div>)}</div> : <p className="mt-2 text-xs text-[var(--rz-muted)]">No saved products yet.</p>}</section><section className="mt-6 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Profile · stored on this device</h3><div className="mt-3 grid gap-2 sm:grid-cols-2"><label className="text-xs">Display name<input value={customerProfileName} onChange={event=>setCustomerProfileName(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"/></label><label className="text-xs">Email or phone<input value={customerProfileContact} onChange={event=>setCustomerProfileContact(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"/></label></div><p className="mt-2 text-[10px] text-[var(--rz-muted)]">This is a local profile preference, not an authenticated customer account.</p></section><section className="mt-6 border-t border-[var(--rz-border)] pt-5"><div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">Orders · {customerOrders.length}</h3><span className="text-[10px] text-[var(--rz-muted)]">Preview history</span></div>{customerOrders.length ? <div className="mt-3 space-y-3">{customerOrders.map(order=><article key={order.id} className="rounded-xl border border-[var(--rz-border)] p-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs font-semibold">{order.id}</p><p className="mt-1 text-[10px] text-[var(--rz-muted)]">{new Date(order.createdAt).toLocaleString()} · {order.items.length} products</p></div><strong className="text-sm">{money(order.totalCents)}</strong></div><ol className="mt-3 space-y-2 border-l border-[var(--rz-border)] pl-3 text-xs"><li><strong>Preview order recorded</strong><span className="ml-2 text-[var(--rz-muted)]">{new Date(order.createdAt).toLocaleDateString()}</span></li><li className="text-[var(--rz-muted)]">Seller processing · not connected</li><li className="text-[var(--rz-muted)]">Delivery · no carrier booking</li></ol><details className="mt-3 text-xs"><summary className="cursor-pointer font-medium">Setup guide</summary><ul className="mt-2 space-y-2 text-[var(--rz-muted)]">{setupSteps(order.items.map(item => products.find(p => p.id === item.productId)?.category).filter((c): c is string => Boolean(c))).map(g => <li key={g.category}><strong>{g.category}:</strong> {g.step}</li>)}</ul></details><div className="mt-3 flex flex-wrap gap-2"><button onClick={()=>void onReorder(order)} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Reorder</button><button onClick={()=>{setReturnOrder(order);setReturnProductIds(order.items.map(item=>item.productId));setReturnReason("Changed my mind")}} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Request return</button></div></article>)}</div> : <p className="mt-2 text-xs text-[var(--rz-muted)]">No preview orders on this device yet.</p>}</section><section className="mt-6 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">My reviews</h3><p className="mt-2 text-xs text-[var(--rz-muted)]">You have not submitted any reviews on this device. Review submission and verified purchase checks require the customer review API.</p></section><section className="mt-6 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Saved addresses · {addresses.length}</h3>{addresses.map(address=><div key={address.id} className="mt-2 flex items-start justify-between gap-3 rounded-lg border border-[var(--rz-border)] p-3 text-xs"><div><strong>{address.label}{address.isDefault?" · Default":""}</strong><p className="mt-1 text-[var(--rz-muted)]">{address.recipient} · {address.address}, {address.city} {address.postalCode}</p></div><button onClick={()=>setAddresses(current=>current.filter(item=>item.id!==address.id))} className="min-h-8 text-[var(--rz-danger)] underline">Remove</button></div>)}<div className="mt-3 grid gap-2 sm:grid-cols-2"><input value={addressDraft.label} onChange={event=>setAddressDraft(current=>({...current,label:event.target.value}))} placeholder="Label" className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-xs"/><input value={addressDraft.recipient} onChange={event=>setAddressDraft(current=>({...current,recipient:event.target.value}))} placeholder="Recipient" className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-xs"/><input value={addressDraft.address} onChange={event=>setAddressDraft(current=>({...current,address:event.target.value}))} placeholder="Street address" className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-xs sm:col-span-2"/><input value={addressDraft.city} onChange={event=>setAddressDraft(current=>({...current,city:event.target.value}))} placeholder="City" className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-xs"/><input value={addressDraft.postalCode} onChange={event=>setAddressDraft(current=>({...current,postalCode:event.target.value}))} placeholder="Postal code" className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-xs"/></div><button disabled={!addressDraft.recipient.trim()||!addressDraft.address.trim()||!addressDraft.city.trim()} onClick={()=>{setAddresses(current=>[{id:`address-${Date.now()}`,...addressDraft,isDefault:current.length===0},...current]);setAddressDraft({label:"Home",recipient:"",address:"",city:"",postalCode:""})}} className="mt-3 min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Save address locally</button><p className="mt-2 text-[10px] text-[var(--rz-muted)]">Addresses are stored in this browser only.</p></section><section className="mt-6 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Shopping preferences</h3><label className="mt-3 block text-xs">Preferred budget · USD<input type="number" min="1" value={customerBudget} onChange={event=>setCustomerBudget(event.target.value)} placeholder="No budget set" className="mt-2 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"/></label><label className="mt-3 block text-xs">Preferred brands<input key={preferredBrands.join("|")} defaultValue={preferredBrands.join(", ")} onBlur={event=>setPreferredBrands([...new Set(event.target.value.split(",").map(item=>item.trim()).filter(Boolean))])} placeholder="Separate brands with commas" className="mt-2 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"/></label><label className="mt-3 block text-xs">Preferred categories<select multiple value={preferredCategories} onChange={event=>setPreferredCategories(Array.from(event.target.selectedOptions).map(option=>option.value))} className="mt-2 min-h-28 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-2">{categories.map(item=><option key={item} value={item}>{item}</option>)}</select></label><p className="mt-2 text-[10px] text-[var(--rz-muted)]">Saved in this browser. Matching products come first under the Featured sort in Shop; nothing is hidden.</p><label className="mt-3 flex items-center justify-between gap-3 text-xs">Appearance<select aria-label="Appearance preference" value={themeMode} onChange={event => onSetTheme(event.target.value as "light" | "dark" | "system")} className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"><option value="light">Light</option><option value="dark">Dark</option><option value="system">System</option></select></label><label className="mt-3 flex items-center justify-between gap-3 text-xs">Shopping assistant<input type="checkbox" checked={assistantEnabled} onChange={event => setAssistantEnabled(event.target.checked)}/></label><label className="mt-3 flex items-center justify-between gap-3 text-xs">In-app notifications<input type="checkbox" checked={notificationsEnabled} onChange={event => setNotificationsEnabled(event.target.checked)}/></label><label className="mt-3 flex items-center justify-between gap-3 text-xs">Reduced motion<input type="checkbox" checked={reducedMotion} onChange={event => setReducedMotion(event.target.checked)}/></label><label className="mt-3 flex items-center justify-between gap-3 text-xs">Density<select aria-label="Shopping density" value={density} onChange={event => setDensity(event.target.value as "comfortable" | "compact")} className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label><div className="mt-5 flex flex-wrap gap-2"><button onClick={exportLocalData} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Export local data</button><button onClick={deleteLocalData} className="min-h-10 rounded-lg border border-[var(--rz-danger)] px-3 text-xs text-[var(--rz-danger)]">Delete local data</button></div></section><p className="mt-5 text-xs text-[var(--rz-muted)]">Preview orders, addresses and return requests are local to this browser. Verified reviews, customer sign-in and cross-device order history require customer-account APIs.</p></Modal>}
    <BackToTop reducedMotion={reducedMotion} />
    {aboutOpen && <Modal title="About Rezalee" onClose={() => setAboutOpen(false)}><p className="text-sm leading-7 text-[var(--rz-muted)]">Rezalee connects product discovery with intelligent commercial operations. The customer experience helps people explore, compare and build compatible setups; the merchant workspace helps teams review catalog, inventory and workflow decisions.</p><p className="mt-5 rounded-xl bg-[var(--rz-soft)] p-4 text-xs leading-5 text-[var(--rz-muted)]">This preview uses a seeded sample catalog. Sample customer profiles, reviews and order-history records are seeded synthetic data, not independent market data. Orders created through this checkout are preview records: no payment, refund or fulfilment order is created. Some customer requests and preferences are stored only in this browser.</p></Modal>}
    {detail && <ProductDetail watching={detail ? watchedIds.includes(detail.id) : false} onToggleWatch={onToggleWatch} onUseInPlan={onUseInPlan ? id => { closeProduct(); onUseInPlan(id) } : undefined} product={detail} products={products} publishedBundles={bundles} onClose={closeProduct} onAddToCart={id => { closeProduct(); onAddToCart(id) }} onOpen={openProduct} ownedIds={ownedIds} onToggleOwned={toggleOwned} cartPending={cartPending} onAskAI={product => { setDetail(null); onOpenAI(`Help me evaluate ${product.name} and suggest compatible options.`, product.id) }} />}
  </>
}
