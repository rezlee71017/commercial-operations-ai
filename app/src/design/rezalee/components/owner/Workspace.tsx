import { useEffect, useMemo, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { usePersistedState } from "../../hooks/usePersistedState"
import AIHubPanel from "./AIHubPanel"
import PythonInsights from "./PythonInsights"
import ProductAnalysis from "./ProductAnalysis"
import SellerOperations from "./SellerOperations"
import { seedReviews } from "../../data/sample-feedback"
import SellerAIHelpers from "./SellerAIHelpers"
import { catalogCsv, parseCatalogCsv, type CatalogCsvRow } from "../../data/catalog-csv"
import LocalDemandAnalytics from "./LocalDemandAnalytics"
import DemandInsights from "./DemandInsights"
import SellerDemand from "./SellerDemand"
import SellerDashboard from "./SellerDashboard"
import ActionCenter from "./ActionCenter"
import RunDetail from "../ops/RunDetail"
import SellerAgent from "./SellerAgent"
import DataQuality from "./DataQuality"
import RequestBox from "./RequestBox"
import StockOutlookPanel from "./StockOutlookPanel"
import AIConnection from "./AIConnection"
import CustomerDirectory from "./CustomerDirectory"
import { pathForTab, sectionOf, sections, tabForPath, tabLabel, type WorkspaceTab } from "../../data/studio-nav"
import ErrorBoundary from "../shared/ErrorBoundary"
import type { MerchantProduct, Proposal, Rules, Run } from "../../types"
import { categories, money, checkProposal, bundle, creatorBundle } from "../../data/api"
import { Badge, Button, Card, Drawer, EmptyState, Input, Modal, Photo, Table, Wordmark } from "../shared/UI"
import Icon from "../shared/Icon"
import { deterministicCommandInterpreter, type CommandPreview, type CommandOrder } from "../../data/command-interpreter"
import { withOperatorToken } from "@/core/operator-auth-client"
import { productFallback } from "../../data/productImages"

type SellerBundleDraft = { id: string; name: string; productIds: string[]; status: "draft" | "submitted"; updatedAt: string }
const isSellerBundleDrafts = (value: unknown): value is SellerBundleDraft[] => Array.isArray(value) && value.every(item => item && typeof item.id === "string" && typeof item.name === "string" && Array.isArray(item.productIds) && item.productIds.every((id: unknown) => typeof id === "string") && (item.status === "draft" || item.status === "submitted") && typeof item.updatedAt === "string")

type Props = {
  products: MerchantProduct[]
  runs: Run[]
  rules: Rules
  bundles: Proposal[]
  notice?: string
  operatorToken: string
  onOperatorTokenChange: (token: string) => void
  onRefreshRuns?: () => Promise<boolean>
  onApprove: (id: string, note: string) => void
  onReject: (id: string, note: string) => void
  onRetry: (id: string) => void
  onEditProposal: (id: string, proposal: Proposal) => void
  onSaveRules: (rules: Rules) => Promise<boolean> | boolean
  onSubmitRequest: (request: string) => Promise<void> | void
  onCatalogChanged?: () => Promise<void> | void
  onEditProduct: (id: string, priceCents: number, stock: number) => Promise<string | null>
  persisted?: boolean
  onExit: () => void
  darkTheme: boolean
  themeMode: "light" | "dark" | "system"
  onSetTheme: (mode: "light" | "dark" | "system") => void
}


function categoryMedian(products: MerchantProduct[], category: string): number {
  const values = products.filter(product => product.category === category).map(product => product.stock).sort((a, b) => a - b)
  if (!values.length) return 0
  const middle = Math.floor(values.length / 2)
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2
}

function isRelativeExcess(product: MerchantProduct, products: MerchantProduct[], threshold = 5): boolean {
  const median = categoryMedian(products, product.category)
  return product.stock > threshold && median > 0 && product.stock > median * 2
}



function stockLabel(product: MerchantProduct, products: MerchantProduct[], threshold = 5): string {
  if (product.stock <= 0) return "Out of stock"
  if (product.stock <= threshold) return "Low stock"
  if (isRelativeExcess(product, products, threshold)) return "Relative excess"
  return "Healthy"
}

const isString = (value: unknown): value is string => typeof value === "string"
const isBoolean = (value: unknown): value is boolean => typeof value === "boolean"
const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === "string")
const isReorderThreshold = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 100
const isAITone = (value: unknown): value is "concise"|"balanced"|"detailed" => value === "concise" || value === "balanced" || value === "detailed"
type SavedProductView = { id: string; name: string; category: string; query: string; stockFilter: "all"|"low"|"out"|"healthy" }
const isSavedProductViews = (value: unknown): value is SavedProductView[] => Array.isArray(value) && value.every(item => item && typeof item.id === "string" && typeof item.name === "string" && typeof item.category === "string" && typeof item.query === "string" && ["all","low","out","healthy"].includes(item.stockFilter))

export default function Workspace(props: Props) {
  const { products, runs, rules, bundles, notice, operatorToken, onOperatorTokenChange, onRefreshRuns, onSaveRules, onSubmitRequest, onExit, persisted, darkTheme, themeMode, onSetTheme } = props
  const pathname = usePathname()
  const router = useRouter()
  const [tab, setTab] = useState<WorkspaceTab>("Overview")
  const [seenPath, setSeenPath] = useState("")
  if (seenPath !== pathname) {
    setSeenPath(pathname)
    setTab(tabForPath(pathname))
  }
  const [sellerLowStockThreshold, setSellerLowStockThreshold] = usePersistedState<number>("sellerLowStockThreshold", 5, (value): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 50)
  const [sellerStoreName, setSellerStoreName] = usePersistedState<string>("sellerStoreName", "Rezalee Store", isString)
  const [sellerStoreLogoUrl, setSellerStoreLogoUrl] = usePersistedState<string>("sellerStoreLogoUrl", "", isString)
  const [sellerStoreContact, setSellerStoreContact] = usePersistedState<string>("sellerStoreContact", "", isString)
  const [sellerReorderThreshold, setSellerReorderThreshold] = usePersistedState<number>("sellerReorderThreshold", 10, isReorderThreshold)
  const [sellerDeliveryOptions, setSellerDeliveryOptions] = usePersistedState<string[]>("sellerDeliveryOptions", ["Standard"], isStringArray)
  const [sellerNotifications, setSellerNotifications] = usePersistedState<boolean>("sellerNotifications", true, isBoolean)
  const [sellerAITone, setSellerAITone] = usePersistedState<"concise"|"balanced"|"detailed">("sellerAITone", "balanced", isAITone)
  const [sellerApprovalPreferences, setSellerApprovalPreferences] = usePersistedState<string[]>("sellerApprovalPreferences", ["price", "discount", "catalog-wide"], isStringArray)
  const [sellerDashboardWidgets, setSellerDashboardWidgets] = usePersistedState<string[]>("sellerDashboardWidgets", ["attention", "approvals", "catalog"], isStringArray)
  useEffect(() => {
    if ((tab === "Overview" || tab === "Approvals") && onRefreshRuns) void onRefreshRuns()
  }, [tab, onRefreshRuns])
  const [pendingPromotions, setPendingPromotions] = useState(0)
  useEffect(() => {
    let active = true
    fetch("/api/operator/promotions", { headers: withOperatorToken({ Accept: "application/json" }, operatorToken), cache: "no-store" })
      .then(response => (response.ok ? response.json() : null))
      .then((body: { promotions?: Array<{ status: string }> } | null) => { if (active && body?.promotions) setPendingPromotions(body.promotions.filter(p => p.status === "pending").length) })
      .catch(() => undefined)
    return () => { active = false }
  }, [tab, operatorToken])
  const [selectedId, setSelectedId] = useState<string>()
  const pending = runs.filter(run => run.status === "awaiting_approval")
  const selected = runs.find(run => run.id === selectedId) ?? pending[0] ?? runs[0]
  const [category, setCategory] = useState("All")
  const [query, setQuery] = useState("")
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out" | "healthy">("all")
  const [productViewMode, setProductViewMode] = useState<"table"|"grid">("table")
  const [savedViews, setSavedViews] = usePersistedState<SavedProductView[]>("sellerSavedViews", [], isSavedProductViews)
  const [viewName, setViewName] = useState("")
  const [activeSavedView, setActiveSavedView] = useState("")
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([])
  const [inlinePriceDrafts, setInlinePriceDrafts] = useState<Record<string,string>>({})
  const [inlineStockDrafts, setInlineStockDrafts] = useState<Record<string,string>>({})
  const [inlineNotice, setInlineNotice] = useState("")
  const [bulkStockValue, setBulkStockValue] = useState("10")
  const [bulkStockMode, setBulkStockMode] = useState<"set"|"delta">("set")
  const [bulkNotice, setBulkNotice] = useState("")
  const [csvPreview, setCsvPreview] = useState<CatalogCsvRow[]>([])
  const [csvErrors, setCsvErrors] = useState<string[]>([])
  const [csvNotice, setCsvNotice] = useState("")
  const [csvBusy, setCsvBusy] = useState(false)
  const [copilotBusy, setCopilotBusy] = useState(false)
  const [copilotError, setCopilotError] = useState("")
  const [draft, setDraft] = useState(rules)
  const [syncedRules, setSyncedRules] = useState(rules)
  if (syncedRules !== rules) { setSyncedRules(rules); setDraft(rules) }
  const [confirm, setConfirm] = useState(false)
  const [savingRules, setSavingRules] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [previewTemplate, setPreviewTemplate] = useState<"remote" | "creator">("remote")
  const [edit, setEdit] = useState<MerchantProduct | null>(null)
  const [editMode, setEditMode] = useState<"catalog" | "stock">("catalog")
  const [price, setPrice] = useState("")
  const [stock, setStock] = useState("")
  const [saving, setSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [whatIfDiscount, setWhatIfDiscount] = useState(0)
  const [tierMinItems, setTierMinItems] = useState("")
  const [tierMinCategories, setTierMinCategories] = useState("")
  const [tierDiscount, setTierDiscount] = useState("")
  const [dismissed, setDismissed] = useState<unknown>("")
  const [commandOpen, setCommandOpen] = useState(false)
  const [commandText, setCommandText] = useState("")
  const [commandPreview, setCommandPreview] = useState<CommandPreview | null>(null)
  const [commandBusy, setCommandBusy] = useState(false)
  const [recentCommands, setRecentCommands] = useState<string[]>([])
  const [pinnedCommands, setPinnedCommands] = usePersistedState<string[]>("sellerPinnedCommands", [], isStringArray)
  const [bundleDrafts, setBundleDrafts] = usePersistedState<SellerBundleDraft[]>("sellerBundleDrafts", [], isSellerBundleDrafts)
  const [bundleDraftName, setBundleDraftName] = useState("New store bundle")
  const [bundleDraftIds, setBundleDraftIds] = useState<string[]>([])
  const [bundleSubmitBusy, setBundleSubmitBusy] = useState(false)
  const [bundleNotice, setBundleNotice] = useState("")
  const bundleDraftProducts = bundleDraftIds.map(id => products.find(product => product.id === id)).filter((product): product is MerchantProduct => Boolean(product))
  const bundleDraftPriceCents = bundleDraftProducts.reduce((sum, product) => sum + product.priceCents, 0)
  const bundleDraftCostCents = bundleDraftProducts.reduce((sum, product) => sum + product.costCents, 0)
  const bundleDraftMarginPct = bundleDraftProducts.some(product => product.isSynthetic) ? null : bundleDraftPriceCents > 0 ? ((bundleDraftPriceCents - bundleDraftCostCents) / bundleDraftPriceCents) * 100 : null
  const bundleDraftChecks = bundleDraftProducts.length >= 2 ? checkProposal({ items: bundleDraftProducts.map(product => ({ productId: product.id, qty: 1 })), discountPct: 0, explanation: "Seller draft preview" }, rules, products) : []

  const low = products.filter(product => !product.isSynthetic && product.stock > 0 && product.stock <= sellerLowStockThreshold)
  const outOfStock = products.filter(product => !product.isSynthetic && product.stock <= 0)
  const excess = products.filter(product => !product.isSynthetic && isRelativeExcess(product, products, sellerLowStockThreshold))
  const hasLiveInventory = products.some(product => !product.isSynthetic)
  const panel = "min-w-0 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 md:p-6"
  const filtered = products.filter(product => (category === "All" || product.category === category) && `${product.name} ${product.brand} ${product.kind}`.toLowerCase().includes(query.toLowerCase()) && (stockFilter === "all" || (((stockFilter === "out" && product.stock <= 0) || (stockFilter === "low" && product.stock > 0 && product.stock <= sellerLowStockThreshold) || (stockFilter === "healthy" && product.stock > sellerLowStockThreshold)))))
  const invalidProduct = price === "" || stock === "" || !Number.isFinite(+price) || +price < 5 || +price > 2500 || !Number.isInteger(+stock) || +stock < 0 || +stock > 999
  const invalidTiers = (draft.bundleDiscountTiers ?? []).some(tier => !tier.id || !Number.isInteger(tier.minItemCount) || tier.minItemCount < 2 || tier.minItemCount > 20 || !Number.isInteger(tier.minCategoryCount) || tier.minCategoryCount < 1 || tier.minCategoryCount > tier.minItemCount || !Number.isFinite(tier.discountPct) || tier.discountPct < 0 || tier.discountPct > 90)
  const invalidRules = !Number.isFinite(draft.minMarginPct) || !Number.isFinite(draft.maxDiscountPct) || draft.minMarginPct < 0 || draft.minMarginPct > 95 || draft.maxDiscountPct < 0 || draft.maxDiscountPct > 90 || invalidTiers
  const previewProposal = previewTemplate === "creator" ? creatorBundle : bundle
  const currentPreviewChecks = checkProposal(previewProposal, rules, products)
  const proposedPreviewChecks = checkProposal(previewProposal, draft, products)
  const previewDiscountChecks = checkProposal({ ...previewProposal, discountPct: whatIfDiscount }, draft, products)
  const choose = (next: WorkspaceTab) => {
    setTab(next)
    router.push(pathForTab(next))
    window.scrollTo({ top: 0 })
  }
  const exportCatalogCsv = () => {
    const blob = new Blob([catalogCsv(products)], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url; anchor.download = "rezalee-catalog.csv"; anchor.click(); URL.revokeObjectURL(url)
  }
  const exportSellerSettings = () => {
    const settings = { storeName:sellerStoreName, logoUrl:sellerStoreLogoUrl, contact:sellerStoreContact, lowStockThreshold:sellerLowStockThreshold, reorderThreshold:sellerReorderThreshold, deliveryOptions:sellerDeliveryOptions, notificationsEnabled:sellerNotifications, aiTone:sellerAITone, requireApprovalFor:sellerApprovalPreferences, dashboardWidgets:sellerDashboardWidgets }
    const url=URL.createObjectURL(new Blob([JSON.stringify(settings,null,2)],{type:"application/json"}))
    const anchor=document.createElement("a");anchor.href=url;anchor.download="rezalee-seller-settings.json";anchor.click();URL.revokeObjectURL(url)
  }
  const readCatalogCsv = async (file?: File) => {
    if (!file) return
    setCsvNotice(""); setCsvErrors([]); setCsvPreview([])
    try {
      const result = parseCatalogCsv(await file.text(), new Set(products.map(product => product.id)))
      if (result.ok) setCsvPreview(result.rows)
      else setCsvErrors(result.errors)
    } catch { setCsvErrors(["The selected CSV file could not be read."]) }
  }
  const applyCatalogCsv = async () => {
    if (!csvPreview.length || csvBusy) return
    if (csvPreview.some(row => products.find(product => product.id === row.id)?.isSynthetic)) {
      setCsvErrors(["Import is previewed, but cannot be applied to seeded catalog rows. Replace these with live merchant records first."])
      return
    }
    setCsvBusy(true); setCsvErrors([]); let failures = 0
    for (const row of csvPreview) {
      const error = await props.onEditProduct(row.id, row.priceCents, row.stock)
      if (error) failures++
    }
    setCsvBusy(false); setCsvNotice(failures ? `Import finished with ${failures} row(s) not saved.` : `${csvPreview.length} catalog row(s) updated.`)
    if (!failures) setCsvPreview([])
  }
  const applyBulkStock = async () => {
    if (!selectedProductIds.length || !hasLiveInventory || csvBusy) return
    const targetRows = products.filter(product => selectedProductIds.includes(product.id) && !product.isSynthetic)
    if (targetRows.length !== selectedProductIds.length) { setBulkNotice("Bulk stock edits are available only for live inventory records."); return }
    const value = Number(bulkStockValue)
    if (!Number.isInteger(value) || (bulkStockMode === "set" ? value < 0 || value > 999 : value < -999 || value > 999)) { setBulkNotice("Enter a whole number within the allowed stock range."); return }
    setCsvBusy(true); let failures = 0
    for (const product of targetRows) {
      const nextStock = bulkStockMode === "set" ? value : Math.max(0, Math.min(999, product.stock + value))
      const error = await props.onEditProduct(product.id, product.priceCents, nextStock)
      if (error) failures++
    }
    setCsvBusy(false); setBulkNotice(failures ? `${failures} selected row(s) could not be updated.` : `${targetRows.length} product stock record(s) updated.`); setSelectedProductIds([])
  }
  const saveProductView = () => {
    if (!viewName.trim()) return
    const view: SavedProductView = { id:`view-${Date.now()}`, name:viewName.trim(), category, query, stockFilter }
    setSavedViews(current=>[view,...current.filter(item=>item.name.toLowerCase()!==view.name.toLowerCase())].slice(0,12))
    setActiveSavedView(view.id); setViewName("")
  }
  const saveInlineProduct = async (product:MerchantProduct) => {
    const priceCents=Number(inlinePriceDrafts[product.id]??product.priceCents)
    const stock=product.isSynthetic?product.stock:Number(inlineStockDrafts[product.id]??product.stock)
    if(!Number.isSafeInteger(priceCents)||priceCents<500||priceCents>250000){setInlineNotice(`${product.name}: price must be an integer from 500 to 250000 cents.`);return}
    if(!Number.isInteger(stock)||stock<0||stock>999){setInlineNotice(`${product.name}: stock must be a whole number from 0 to 999.`);return}
    const error=await props.onEditProduct(product.id,priceCents,stock)
    setInlineNotice(error?`${product.name}: ${error}`:`${product.name} updated.`)
    if(!error){setInlinePriceDrafts(current=>{const next={...current};delete next[product.id];return next});setInlineStockDrafts(current=>{const next={...current};delete next[product.id];return next})}
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setCommandOpen(true) }
      if (event.key === "Escape") setCommandOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
  const previewCommand = async (input = commandText) => {
    const text = input.trim()
    if (!text || commandBusy) return
    setCommandBusy(true); setCommandPreview(null); setCommandText(text)
    try {
      if (/^orders?\s+/i.test(text)) {
        const response = await fetch("/api/operator/orders?limit=500", { headers: withOperatorToken({ Accept:"application/json" }, operatorToken), cache:"no-store" })
        const body: unknown = await response.json().catch(() => null)
        if (!response.ok) throw new Error(typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : `Orders unavailable (${response.status})`)
        const raw = typeof body === "object" && body !== null && "orders" in body ? (body as {orders:unknown}).orders : []
        const orders: CommandOrder[] = Array.isArray(raw) ? raw.flatMap((item):CommandOrder[] => { if (!item || typeof item !== "object") return []; const row=item as Record<string,unknown>; return typeof row.id === "string" && typeof row.status === "string" && typeof row.createdAt === "string" && Number.isInteger(row.totalCents) ? [{ id:row.id,status:row.status,createdAt:row.createdAt,totalCents:Number(row.totalCents),isSynthetic:row.isSynthetic===true,source:typeof row.source==="string"?row.source:undefined }] : [] }) : []
        setCommandPreview(deterministicCommandInterpreter.parse(text, products, { orders }))
      } else if (/draft\s+repl(?:y|ies)|1[- ]star\s+reviews?/i.test(text)) {
        setCommandPreview(deterministicCommandInterpreter.parse(text, products, { reviews: seedReviews }))
      } else setCommandPreview(deterministicCommandInterpreter.parse(text, products))
      setRecentCommands(current => [text, ...current.filter(item => item !== text)].slice(0, 8))
    } catch (error) {
      setCommandPreview({ kind:"unsupported", title:"Could not prepare command", summary:error instanceof Error?error.message:"The command data could not be loaded.", requiresApproval:false })
    } finally { setCommandBusy(false) }
  }
  const runCommand = async () => {
    if (!commandPreview || commandBusy) return
    if (commandPreview.kind === "margin") return
    if (commandPreview.kind === "orders") { setCommandOpen(false); choose("Orders"); return }
    if (commandPreview.kind === "reviews") { setCommandOpen(false); choose("Feedback"); return }
    // Stock and price changes are made where their rules live: the action center and Promotions.
    if (commandPreview.kind === "restock") { setCommandOpen(false); choose("Overview") }
    else if (commandPreview.kind === "discount") { setCommandOpen(false); choose("Promotions") }
  }
  const openEdit = (product: MerchantProduct, mode: "catalog" | "stock") => {
    setEdit(product)
    setEditMode(mode)
    setEditError(null)
    setPrice((product.priceCents / 100).toString())
    setStock(product.stock.toString())
  }
  const prepareOpportunity = async (proposal: Proposal) => {
    const requestText = proposal.id === "creator" ? "Prepare a creator kit for video recording" : "Create a remote-work bundle for a compact home office"
    setCopilotBusy(true); setCopilotError("")
    try { await onSubmitRequest(requestText); choose("Approvals") }
    catch (error) { setCopilotError(error instanceof Error ? error.message : "The workflow request could not be completed.") }
    finally { setCopilotBusy(false) }
  }
  const saveBundleDraft = () => {
    if (bundleDraftIds.length < 2 || bundleDraftIds.length > 4 || !bundleDraftName.trim()) return
    const id = `seller-bundle-${Date.now()}`
    setBundleDrafts(current => [{ id, name: bundleDraftName.trim(), productIds: bundleDraftIds, status: "draft", updatedAt: new Date().toISOString() }, ...current])
    setBundleNotice("Draft saved in this browser. It is not published to the storefront.")
  }
  const submitBundleDraft = async (draftItem: SellerBundleDraft) => {
    if (bundleSubmitBusy) return
    const proposal = { items: draftItem.productIds.map(productId => ({ productId, qty: 1 })), discountPct: 0, explanation: `Seller bundle proposal: ${draftItem.name}` }
    const checks = checkProposal(proposal, rules, products)
    if (checks.some(check => !check.passed)) { setBundleNotice("This draft does not pass the current catalog or commercial rules. Review the checks before submitting."); return }
    setBundleSubmitBusy(true)
    try {
      const response = await fetch("/api/operator/proposals", { method: "POST", headers: withOperatorToken({ "Content-Type": "application/json" }, operatorToken), body: JSON.stringify({ name: draftItem.name, productIds: draftItem.productIds }) })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(typeof body?.error === "string" ? body.error : "The proposal was not saved.")
      await onRefreshRuns?.()
      setBundleDrafts(current => current.map(item => item.id === draftItem.id ? { ...item, status: "submitted", updatedAt: new Date().toISOString() } : item))
      setBundleNotice("Bundle proposal submitted to the existing approval workflow. It is not published yet.")
      choose("Approvals")
    } catch (error) { setBundleNotice(error instanceof Error ? error.message : "Could not submit the bundle proposal.") }
    finally { setBundleSubmitBusy(false) }
  }

  const addBundleTier = () => {
    const minItemCount = Number(tierMinItems)
    const minCategoryCount = Number(tierMinCategories)
    const discountPct = Number(tierDiscount)
    if (!Number.isInteger(minItemCount) || minItemCount < 2 || minItemCount > 20 || !Number.isInteger(minCategoryCount) || minCategoryCount < 1 || minCategoryCount > minItemCount || !Number.isFinite(discountPct) || discountPct < 0 || discountPct > 90) return
    setSaved(false)
    setDraft(current => ({ ...current, bundleDiscountTiers: [...(current.bundleDiscountTiers ?? []), { id: `bundle-tier-${Date.now()}`, minItemCount, minCategoryCount, discountPct }] }))
    setTierMinItems("")
    setTierMinCategories("")
    setTierDiscount("")
  }
  const saveRules = async () => {
    if (invalidRules) return
    setSavingRules(true)
    setSaveError("")
    try {
      const success = await onSaveRules(draft)
      if (!success) {
        setSaveError("The rule change was not saved. Your active rules remain unchanged.")
        return
      }
      setSaved(true)
      setConfirm(false)
    } catch {
      setSaveError("The rule change could not be saved. Your active rules remain unchanged.")
    } finally {
      setSavingRules(false)
    }
  }
  const activity = useMemo(() => runs.flatMap(run => run.events.map((event, index) => ({
    ...event, id: `${run.id}-${index}`, runId: run.id,
  }))).sort((a, b) => b.at.localeCompare(a.at)), [runs])

  return <div data-theme={darkTheme ? "dark" : "light"} className="rz-workspace min-h-screen bg-[var(--rz-bg)] text-[var(--rz-text)] md:flex">
    <aside className="flex shrink-0 flex-col border-b border-[var(--rz-border)] bg-[var(--rz-surface)] p-5 md:sticky md:top-0 md:h-screen md:w-60 md:overflow-y-auto md:border-b-0 md:border-r md:p-6">
      <button onClick={onExit} aria-label="Rezalee storefront" className="min-h-11 text-left"><Wordmark /></button>
      <div className="mb-6 mt-7 hidden md:flex items-center gap-3 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-[var(--rz-orange)] text-sm text-[var(--rz-bg)]">R</span><div><p className="text-sm font-medium">Rezalee Store</p><p className="text-xs text-[var(--rz-muted)]">Merchant workspace</p></div></div>
      <p className="mb-3 hidden text-xs md:block uppercase tracking-[.15em] text-[var(--rz-muted)]">Commercial operations</p>
      <nav aria-label="Merchant" className="flex gap-1 overflow-x-auto md:shrink-0 md:flex-col md:overflow-visible">{sections.map(section => {
        const active = sectionOf(tab).id === section.id
        const count = section.id === "Intelligence" ? pending.length : section.id === "Growth" ? pendingPromotions : section.id === "Catalog" && hasLiveInventory ? low.length + outOfStock.length : 0
        return <div key={section.id} className="shrink-0"><button onClick={() => choose(section.tabs[0])} aria-current={active ? "page" : undefined} className={`flex min-h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-left text-sm ${active ? "bg-[var(--rz-green)] font-medium text-[var(--rz-bg)]" : "text-[var(--rz-muted)] hover:bg-[var(--rz-bg)]"}`}><Icon name={section.icon} size={18} />{section.id}{count > 0 && <span className="ml-auto rounded-full bg-[var(--rz-orange-soft)] px-2 py-0.5 text-[10px] text-[var(--rz-orange)]">{count}</span>}</button>
          {section.tabs.length > 1 && <div className="mb-2 ml-5 hidden flex-col border-l border-[var(--rz-border)] pl-3 md:flex">{section.tabs.map(view => <button key={view} onClick={() => choose(view)} aria-current={tab === view ? "page" : undefined} className={`min-h-8 text-left text-xs ${tab === view ? "font-semibold text-[var(--rz-orange)]" : "text-[var(--rz-muted)] hover:text-[var(--rz-text)]"}`}>{tabLabel[view] ?? view}</button>)}</div>}
        </div>
      })}</nav>
      <div className="mt-auto hidden pt-7 md:block"><button onClick={() => choose("Seller agent")} className="flex min-h-11 items-center gap-2 text-sm text-[var(--rz-muted)]">Seller agent ↗</button><button onClick={onExit} className="flex min-h-11 items-center gap-2 text-sm text-[var(--rz-muted)]">↗ View customer store</button><div className="mt-4 border-t border-[var(--rz-border)] pt-4"><p className="text-sm">Store owner <span className="ml-2 text-xs text-[var(--rz-muted)]">Store owner</span></p><p className="mt-2 text-xs text-[var(--rz-muted)]">{persisted ? "Connected to database" : "Local session · catalog API unavailable"}</p></div></div>
    </aside>

    <main className="min-w-0 flex-1">
      <header className="flex min-h-20 flex-wrap items-center justify-between gap-3 border-b border-[var(--rz-border)] px-5 md:px-9"><p className="text-sm text-[var(--rz-muted)]">Workspace {sectionOf(tab).id !== tab && <><span className="px-3">/</span>{sectionOf(tab).id}</>}<span className="px-3">/</span><span className="text-[var(--rz-text)]">{tabLabel[tab] ?? tab}</span></p><div className="flex flex-wrap items-center gap-2">{pending.length > 0 && <button type="button" onClick={() => choose("Approvals")} className="min-h-11 rounded-lg bg-[var(--rz-orange-soft)] px-3 text-xs font-semibold text-[var(--rz-orange)]">{pending.length} to approve</button>}{pendingPromotions > 0 && <button type="button" onClick={() => choose("Promotions")} className="min-h-11 rounded-lg bg-[var(--rz-orange-soft)] px-3 text-xs font-semibold text-[var(--rz-orange)]">{pendingPromotions} promotion(s) waiting</button>}<Button className="border border-[var(--rz-border)] bg-[var(--rz-surface)] text-[var(--rz-text)] hover:bg-[var(--rz-soft)]" onClick={() => { setCommandPreview(null); setCommandOpen(true) }}><Icon name="command" size={15}/> Commands <span className="text-[10px] text-[var(--rz-muted)]">⌘K</span></Button><button type="button" onClick={() => onSetTheme(themeMode === "dark" ? "light" : "dark")} aria-label={themeMode === "dark" ? "Switch to light theme" : "Switch to dark theme"} title={themeMode === "dark" ? "Light theme" : "Dark theme"} className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] text-lg">{themeMode === "dark" ? "☀" : "☾"}</button></div></header>
      {sectionOf(tab).tabs.length > 1 && <nav aria-label={`${sectionOf(tab).id} views`} className="flex gap-1 overflow-x-auto border-b border-[var(--rz-border)] px-5 md:px-9">{sectionOf(tab).tabs.map(view => <button key={view} onClick={() => choose(view)} aria-current={tab === view ? "page" : undefined} className={`min-h-11 shrink-0 border-b-2 px-3 text-sm ${tab === view ? "border-[var(--rz-orange)] font-semibold" : "border-transparent text-[var(--rz-muted)]"}`}>{tabLabel[view] ?? view}{view === "Approvals" && pending.length > 0 ? ` · ${pending.length}` : view === "Promotions" && pendingPromotions > 0 ? ` · ${pendingPromotions}` : ""}</button>)}</nav>}
      <div className="mx-auto max-w-[1500px] p-5 md:p-9">
        {notice && notice !== dismissed && <p role="alert" className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-[var(--rz-danger)] bg-[var(--rz-danger-soft)] p-3 text-sm text-[var(--rz-danger)]"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setDismissed(notice)} className="shrink-0 font-semibold">×</button></p>}
        <div className="mb-7 flex flex-wrap items-start justify-between gap-4"><div><p className="mb-2 text-xs uppercase tracking-[.15em] text-[var(--rz-orange)]">Intelligence. With oversight.</p><h1 className="font-display text-3xl font-medium tracking-tight md:text-4xl">{tab === "Overview" ? "Your business, in focus." : tabLabel[tab] ?? tab}</h1><p className="mt-3 max-w-2xl text-sm text-[var(--rz-muted)]">{tab === "Overview" ? "A shared view of your catalog, inventory, and decisions that need you." : tab === "Products" ? "One workspace for catalog content, stock levels, filters and quick adjustments." : tab === "Orders" ? "Review recorded orders, quote requests and returns." : tab === "Customer list" ? "Search customers, open a profile, keep notes and follow-ups." : tab === "Customers" ? "Explore customer segments and purchase-value summaries." : tab === "Feedback" ? "Review feedback and prepare response drafts." : tab === "Promotions" ? "Time-limited discounts that the margin rule allows and you approve." : tab === "Analytics" ? "Order-backed analytics, operational signals and recommendations that remain subject to seller rules and human approval." : "Connected to the same catalog customers explore. Actions remain reviewable and policy-checked."}</p></div>{tab === "Overview" && <Button onClick={() => choose("Seller agent")}>Ask the seller agent <Icon name="arrow" size={16} /></Button>}</div>

        {tab === "Overview" && <>
          <RequestBox onSubmit={onSubmitRequest} onDone={() => choose("Approvals")} />
          <ActionCenter operatorToken={operatorToken} onChanged={() => void props.onCatalogChanged?.()} />
          <StockOutlookPanel operatorToken={operatorToken} compact onOpen={() => choose("Analytics")} />
          <section className="mb-6 flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-6"><div className="flex items-start gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--rz-orange)] text-[var(--rz-bg)]"><Icon name="spark" /></span><div><h2 className="text-lg font-medium">Your next best action is ready.</h2><p className="mt-2 max-w-xl text-sm leading-6 text-[var(--rz-muted)]">Stored proposals are available in the approval centre. {hasLiveInventory ? `${low.length + outOfStock.length} products need stock attention.` : "Live inventory data is not connected; stock alerts are withheld."} Catalog changes and workflow decisions are checked against the current server state.</p></div></div><button onClick={() => choose("Approvals")} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Review proposals →</button></section>

          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[["Catalog products", products.length, `${new Set(products.map(product => product.category)).size} technology groups`], ["Low / out of stock", hasLiveInventory ? low.length + outOfStock.length : "—", hasLiveInventory ? "Live stock snapshot" : "Live inventory not connected"], ["Awaiting approval", pending.length, `${bundles.length} published bundle(s)`], ["Catalog source", persisted ? "API" : "Local", persisted ? "Connected product endpoint" : "Local fallback data"]].map(([label, value, note]) => <article className={panel} key={label}><p className="text-sm text-[var(--rz-muted)]">{label}</p><strong className="my-4 block font-display text-4xl font-medium">{value}</strong><p className="text-xs text-[var(--rz-muted)]">{note}</p></article>)}</div>

          <SellerDashboard operatorToken={operatorToken} products={products} onOpenOrders={()=>choose("Orders")} />

          <div className="mb-6 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
            <section className={`${panel} flex flex-col justify-between`}><div><h2 className="text-lg">Approval centre</h2><p className="mt-2 text-sm leading-6 text-[var(--rz-muted)]">All stored proposals, edits and decisions are managed in one database-backed queue. Every approval re-checks current stock and seller rules.</p></div><button onClick={() => choose("Approvals")} className="mt-5 min-h-11 w-fit rounded-xl bg-[var(--rz-orange-action)] px-4 text-sm font-semibold text-[var(--rz-bg)]">Open approval centre →</button></section>
            <section className={panel}><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg">Inventory attention</h2><button onClick={() => choose("Products")} className="min-h-11 text-xs text-[var(--rz-orange)]">Manage ↗</button></div>{hasLiveInventory ? [...outOfStock, ...low, ...excess.filter(product => !low.includes(product) && !outOfStock.includes(product))].slice(0, 5).map(product => <div key={product.id} className="flex items-center gap-3 border-t border-[var(--rz-border)] py-3"><Photo src={product.imageUrl} alt={product.name} fallbackSrc={productFallback(product.category)} className="h-12 w-12 rounded-lg" illustrative={false}/><div className="min-w-0 flex-1"><p className="truncate text-sm">{product.name}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.category}</p></div><span className="text-right text-xs text-[var(--rz-muted)]">{product.stock} units<br/>{stockLabel(product, products, sellerLowStockThreshold)}</span></div>) : <p className="py-5 text-sm text-[var(--rz-muted)]">Live inventory is not connected. Sample stock values are excluded from operational alerts.</p>}<p className="mt-3 text-xs leading-5 text-[var(--rz-muted)]">Low-stock threshold: {sellerLowStockThreshold} units. Relative excess is compared with the category median, not a demand forecast.</p></section>
          </div>

          <div className="mb-6 grid gap-6 lg:grid-cols-2"><section className={panel}><h2 className="text-lg">Demand signals</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">See what shoppers planned and could not get, and the offers that would close the gap.</p><button onClick={()=>choose("Demand")} className="mt-4 min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Open demand & offers →</button></section><section className={panel}><h2 className="text-lg">Recent recorded activity</h2>{activity.slice(0, 5).length ? activity.slice(0, 5).map(event => <div key={event.id} className="block min-h-12 w-full border-t border-[var(--rz-border)] py-3 text-left"><span className="block text-xs text-[var(--rz-muted)]">{event.runId} · {new Date(event.at).toLocaleString()}</span><span className="mt-1 block text-sm">{event.step}</span></div>) : <p className="mt-4 text-sm text-[var(--rz-muted)]">No recorded activity yet.</p>}</section></div>

        </>}

        {tab === "Customer list" && <CustomerDirectory products={products} operatorToken={operatorToken} />}
        {tab === "Analytics" && <StockOutlookPanel operatorToken={operatorToken} />}
        {tab === "Settings" && <AIConnection operatorToken={operatorToken} />}
        {tab === "Demand" && <SellerDemand products={products} operatorToken={operatorToken} />}
        {tab === "Data quality" && <DataQuality products={products} rules={rules} />}
        {tab === "Product analysis" && <ErrorBoundary label="Product analysis"><ProductAnalysis products={products} /></ErrorBoundary>}
        {tab === "Seller agent" && <SellerAgent operatorToken={operatorToken} onProposed={kind => { if (kind === "bundle") void onRefreshRuns?.(); choose(kind === "bundle" ? "Approvals" : "Promotions") }} />}
        {tab === "Products" && <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">Products & stock</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">One catalog view for customer-facing details, stock status and seller economics.</p></div><div className="flex flex-wrap gap-2"><Input aria-label="Search products" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name, brand or type" className="min-w-0"/><select aria-label="Product category" value={category} onChange={event => setCategory(event.target.value)} className="min-h-11 max-w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"><option value="All">All categories</option>{categories.map(item => <option key={item}>{item}</option>)}</select><select aria-label="Stock status filter" value={stockFilter} onChange={event => setStockFilter(event.target.value as "all" | "low" | "out" | "healthy")} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"><option value="all">All stock</option><option value="low">Low stock</option><option value="out">Out of stock</option><option value="healthy">Healthy stock</option></select>{!hasLiveInventory && <span className="self-center text-[10px] text-[var(--rz-muted)]">Filtering sample stock</span>}<div className="flex rounded-lg border border-[var(--rz-border)] p-1"><button onClick={()=>setProductViewMode("table")} aria-pressed={productViewMode==="table"} className={`min-h-9 rounded-md px-3 text-xs ${productViewMode==="table"?"bg-[var(--rz-green-soft)] text-[var(--rz-green)]":"text-[var(--rz-muted)]"}`}>Table</button><button onClick={()=>setProductViewMode("grid")} aria-pressed={productViewMode==="grid"} className={`min-h-9 rounded-md px-3 text-xs ${productViewMode==="grid"?"bg-[var(--rz-green-soft)] text-[var(--rz-green)]":"text-[var(--rz-muted)]"}`}>Grid</button></div></div></div>
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-3"><span className="text-xs font-semibold">Saved views</span><select aria-label="Saved product views" value={activeSavedView} onChange={event=>{const view=savedViews.find(item=>item.id===event.target.value);setActiveSavedView(event.target.value);if(view){setCategory(view.category);setQuery(view.query);setStockFilter(view.stockFilter)}}} className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-xs"><option value="">Choose a saved view</option>{savedViews.map(view=><option key={view.id} value={view.id}>{view.name}</option>)}</select><Input value={viewName} onChange={event=>setViewName(event.target.value)} placeholder="Name current view" className="max-w-48"/><button onClick={saveProductView} disabled={!viewName.trim()} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Save view</button>{activeSavedView&&<button onClick={()=>setSavedViews(current=>current.filter(view=>view.id!==activeSavedView))} className="min-h-10 rounded-lg px-2 text-xs text-[var(--rz-danger)]">Delete view</button>}</div>
          <div className="grid gap-3 sm:grid-cols-3"><article className={panel}><p className="text-xs text-[var(--rz-muted)]">Low stock · ≤ {sellerLowStockThreshold} units</p><p className="mt-2 font-display text-3xl">{hasLiveInventory ? low.length : "—"}</p></article><article className={panel}><p className="text-xs text-[var(--rz-muted)]">Out of stock</p><p className="mt-2 font-display text-3xl">{hasLiveInventory ? outOfStock.length : "—"}</p></article><article className={panel}><p className="text-xs text-[var(--rz-muted)]">Relative excess · &gt; 2× category median</p><p className="mt-2 font-display text-3xl">{hasLiveInventory ? excess.length : "—"}</p></article></div>
          <Card className="p-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="text-sm font-semibold">Bulk tools & CSV</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Change many products at once in Excel: 1) Export CSV, 2) edit price or stock cells (money is in cents, so 1999 means $19.99; keep the id column), 3) Import CSV and review the preview before anything is saved. The export includes your cost values.</p></div><div className="flex flex-wrap gap-2"><Button onClick={exportCatalogCsv} className="border border-[var(--rz-border)] bg-[var(--rz-surface)] text-[var(--rz-text)]">Export CSV</Button><label className="flex min-h-11 cursor-pointer items-center rounded-xl border border-[var(--rz-border)] px-3 text-xs">Import CSV<input type="file" accept=".csv,text/csv" className="sr-only" onChange={event=>void readCatalogCsv(event.target.files?.[0])}/></label></div></div>{csvErrors.length>0&&<div role="alert" className="mt-3 rounded-lg bg-[var(--rz-danger-soft)] p-3 text-xs text-[var(--rz-danger)]">{csvErrors.map(error=><p key={error}>{error}</p>)}</div>}{csvPreview.length>0&&<div className="mt-3 rounded-xl border border-[var(--rz-border)] p-3"><p className="text-xs font-semibold">Import preview · {csvPreview.length} rows</p><div className="mt-2 max-h-32 space-y-1 overflow-auto text-xs">{csvPreview.map(row=><p key={row.id}>{row.id} · {money(row.priceCents)} · stock {row.stock}</p>)}</div><Button className="mt-3" disabled={csvBusy} onClick={()=>void applyCatalogCsv()}>{csvBusy?"Applying…":"Apply import"}</Button></div>}{csvNotice&&<p role="status" className="mt-3 text-xs text-[var(--rz-muted)]">{csvNotice}</p>}<div className="mt-4 flex flex-wrap items-end gap-2 border-t border-[var(--rz-border)] pt-4"><span className="text-xs text-[var(--rz-muted)]">{selectedProductIds.length} selected</span><select value={bulkStockMode} onChange={event=>setBulkStockMode(event.target.value as "set"|"delta")} className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-xs"><option value="set">Set stock to</option><option value="delta">Adjust stock by</option></select><Input type="number" value={bulkStockValue} onChange={event=>setBulkStockValue(event.target.value)} className="max-w-28" aria-label="Bulk stock value"/><Button disabled={!selectedProductIds.length||!hasLiveInventory||csvBusy} onClick={()=>void applyBulkStock()}>Apply bulk stock</Button>{!hasLiveInventory&&<span className="text-[10px] text-[var(--rz-muted)]">Bulk stock editing awaits live inventory records.</span>}{bulkNotice&&<p role="status" className="w-full text-xs text-[var(--rz-muted)]">{bulkNotice}</p>}</div></Card>
          <div className={productViewMode==="table"?"overflow-hidden rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)]":"hidden"}><Table className="min-w-[1040px] text-left text-sm"><thead><tr className="border-b border-[var(--rz-border)] text-xs text-[var(--rz-muted)]">{["Select", "Product", "Category", "Price", "Gross margin", "On hand", "Stock status", "Actions"].map(label => <th key={label} className="px-4 py-4 font-medium">{label}</th>)}</tr></thead><tbody>{filtered.map(product => { const margin = product.priceCents > 0 && product.costCents > 0 ? (product.priceCents - product.costCents) / product.priceCents * 100 : null; const status = product.isSynthetic ? "Not live" : product.stock <= 0 ? "Out of stock" : product.stock <= sellerLowStockThreshold ? "Low stock" : "Healthy"; return <tr key={product.id} className="border-b border-[var(--rz-border)] last:border-0"><td className="px-4 py-3"><input aria-label={`Select ${product.name}`} type="checkbox" checked={selectedProductIds.includes(product.id)} onChange={event=>setSelectedProductIds(current=>event.target.checked?[...current,product.id]:current.filter(id=>id!==product.id))}/></td><td className="px-4 py-3"><div className="flex items-center gap-3"><Photo src={product.imageUrl} alt={product.name} fallbackSrc={productFallback(product.category)} className="h-12 w-12 rounded-lg"/><div><p className="font-medium">{product.name}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.brand} · {product.kind}</p></div></div></td><td className="px-4 py-3 text-[var(--rz-muted)]">{product.category}</td><td className="px-4 py-3"><strong className="block">{money(product.priceCents)}</strong><input aria-label={`Price in cents for ${product.name}`} type="number" min="500" max="250000" step="1" value={inlinePriceDrafts[product.id]??String(product.priceCents)} onChange={event=>setInlinePriceDrafts(current=>({...current,[product.id]:event.target.value}))} className="mt-1 min-h-8 w-28 rounded-md border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2 text-[10px] tabular-nums"/></td><td className="px-4 py-3 tabular-nums">{product.isSynthetic || margin === null ? "—" : `${margin.toFixed(1)}%`}</td><td className="px-4 py-3 font-semibold tabular-nums">{product.isSynthetic ? "—" : <input aria-label={`Stock units for ${product.name}`} type="number" min="0" max="999" step="1" value={inlineStockDrafts[product.id]??String(product.stock)} onChange={event=>setInlineStockDrafts(current=>({...current,[product.id]:event.target.value}))} className="min-h-8 w-20 rounded-md border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2 text-xs tabular-nums"/>}</td><td className="px-4 py-3"><Badge tone={product.isSynthetic ? "neutral" : product.stock <= sellerLowStockThreshold ? "warning" : "brand"}>{status}</Badge></td><td className="px-4 py-3"><div className="flex flex-wrap gap-2"><button disabled={inlinePriceDrafts[product.id]===undefined&&inlineStockDrafts[product.id]===undefined} onClick={()=>void saveInlineProduct(product)} className="min-h-10 rounded-lg border border-[var(--rz-orange)] px-3 text-xs disabled:opacity-40">Save inline</button><button onClick={() => openEdit(product, "catalog")} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Edit</button><button onClick={() => openEdit(product, "stock")} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Adjust stock</button></div></td></tr>})}</tbody></Table>{!filtered.length && <div className="p-4"><EmptyState title="No matching products" description="Try another search, category or stock filter." action={<button onClick={() => { setQuery(""); setCategory("All"); setStockFilter("all") }} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Clear filters</button>}/></div>}</div>
          <div className={productViewMode==="grid"?"grid gap-3 sm:grid-cols-2 xl:grid-cols-3":"hidden"}>{filtered.map(product=>{const margin=!product.isSynthetic&&product.priceCents>0&&product.costCents>0?(product.priceCents-product.costCents)/product.priceCents*100:null;return <Card key={product.id} className="p-4"><div className="flex items-start gap-3"><input aria-label={`Select ${product.name}`} type="checkbox" checked={selectedProductIds.includes(product.id)} onChange={event=>setSelectedProductIds(current=>event.target.checked?[...current,product.id]:current.filter(id=>id!==product.id))}/><Photo src={product.imageUrl} alt={product.name} fallbackSrc={productFallback(product.category)} className="h-16 w-16 rounded-xl"/><div className="min-w-0 flex-1"><p className="font-medium">{product.name}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{product.brand} · {product.category}</p></div></div><div className="mt-4 flex items-center justify-between gap-3"><strong>{money(product.priceCents)}</strong><Badge tone={product.isSynthetic?"neutral":product.stock<=sellerLowStockThreshold?"warning":"brand"}>{product.isSynthetic?"Not live":product.stock<=0?"Out of stock":product.stock<=sellerLowStockThreshold?"Low stock":"Healthy"}</Badge></div><p className="mt-2 text-xs text-[var(--rz-muted)]">Gross margin {margin===null?"—":`${margin.toFixed(1)}%`} · {product.isSynthetic?"Stock not shown":`${product.stock} units`}</p><div className="mt-3 flex gap-2"><button onClick={()=>openEdit(product,"catalog")} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Edit</button><button onClick={()=>openEdit(product,"stock")} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Adjust stock</button></div></Card>})}{!filtered.length&&<div className="col-span-full"><EmptyState title="No matching products" description="Try another search, category or stock filter."/></div>}</div>
          {inlineNotice&&<p role="status" className="text-xs text-[var(--rz-muted)]">{inlineNotice}</p>}
          <p className="text-xs leading-5 text-[var(--rz-muted)]">Stock alerts and counts are shown only for live inventory records. No stock urgency is inferred from non-live catalog values. Gross margin uses stored integer-cent price and cost values; reserved units and days of cover are not available.</p>
        </section>}

        {tab === "Bundles" && <section className="space-y-6"><div className="grid gap-5 xl:grid-cols-[1fr_1fr]"><Card className="p-5 md:p-6"><h2 className="text-xl font-semibold">Seller Bundle Studio</h2><p className="mt-2 text-sm text-[var(--rz-muted)]">Create a 2–4 product draft, inspect current catalog and commercial checks, then submit it for approval. The storefront is not changed by saving a draft.</p><label className="mt-5 block text-sm">Bundle name<Input value={bundleDraftName} onChange={event => setBundleDraftName(event.target.value)} className="mt-2"/></label><label className="mt-4 block text-sm">Add product<select value="" onChange={event => { if (event.target.value && !bundleDraftIds.includes(event.target.value) && bundleDraftIds.length < 4) setBundleDraftIds(current => [...current, event.target.value]) }} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"><option value="">Choose a catalog product…</option>{products.filter(product => (product.isSynthetic || product.stock > 0) && !bundleDraftIds.includes(product.id)).map(product => <option key={product.id} value={product.id}>{product.name} · {money(product.priceCents)}</option>)}</select></label><div className="mt-4 space-y-2">{bundleDraftIds.map(id => { const product = products.find(item => item.id === id); return product ? <div key={id} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--rz-border)] p-3 text-sm"><span>{product.name}<span className="ml-2 text-xs text-[var(--rz-muted)]">{money(product.priceCents)}</span></span><button onClick={() => setBundleDraftIds(current => current.filter(value => value !== id))} className="text-xs text-[var(--rz-danger)] underline">Remove</button></div> : null })}</div>{bundleDraftProducts.length >= 2 && <div className="mt-4 rounded-lg bg-[var(--rz-bg)] p-3"><div className="flex flex-wrap justify-between gap-2 text-xs"><span>Catalog subtotal</span><strong>{money(bundleDraftPriceCents)}</strong></div><div className="mt-2 flex flex-wrap justify-between gap-2 text-xs"><span>Estimated gross margin (no discount)</span><strong>{bundleDraftMarginPct === null ? "Not available" : `${bundleDraftMarginPct.toFixed(1)}%`}</strong></div><div className="mt-3 space-y-1">{bundleDraftChecks.map(check => <p key={check.rule} className={`text-[10px] ${check.passed ? "text-[var(--rz-success)]" : "text-[var(--rz-danger)]"}`}>{check.passed ? "✓" : "!"} {check.rule}: {check.detail}</p>)}</div><p className="mt-2 text-[10px] text-[var(--rz-muted)]">Preview only. The approval service must recalculate margin, stock and compatibility before any publication.</p></div>}<div className="mt-4 flex flex-wrap gap-2"><Button disabled={bundleDraftIds.length < 2 || bundleDraftIds.length > 4 || !bundleDraftName.trim()} onClick={saveBundleDraft}>Save draft</Button><button onClick={() => { setBundleDraftIds([]); setBundleDraftName("New store bundle"); setBundleNotice("") }} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Clear</button></div>{bundleNotice && <p role="status" className="mt-4 rounded-lg bg-[var(--rz-soft)] p-3 text-xs text-[var(--rz-muted)]">{bundleNotice}</p>}</Card><Card className="p-5 md:p-6"><h2 className="text-xl font-semibold">Published store bundles</h2><p className="mt-2 text-sm text-[var(--rz-muted)]">These are the bundle proposals currently supplied to the storefront. Publishing and unpublishing remain server-controlled.</p><div className="mt-4 space-y-3">{bundles.map((item, index) => <div key={`${item.name}-${index}`} className="rounded-xl border border-[var(--rz-border)] p-3"><div className="flex items-center justify-between gap-3"><strong className="text-sm">{item.name}</strong><Badge tone="brand">Store data</Badge></div><p className="mt-2 text-xs text-[var(--rz-muted)]">{item.items.length} products · {item.explanation}</p></div>)}</div><p className="mt-4 text-xs text-[var(--rz-muted)]">Bundle performance metrics require a bundle-level attribution endpoint and are not estimated here.</p></Card></div><Card className="p-5 md:p-6"><h2 className="font-semibold">Saved drafts</h2>{bundleDrafts.length ? <div className="mt-4 space-y-3">{bundleDrafts.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--rz-border)] p-3"><div><strong className="text-sm">{item.name}</strong><p className="mt-1 text-xs text-[var(--rz-muted)]">{item.productIds.length} products · {item.status} · {new Date(item.updatedAt).toLocaleString()}</p></div><div className="flex gap-2"><button onClick={() => { setBundleDraftName(item.name); setBundleDraftIds(item.productIds); setBundleNotice("Draft loaded for editing. Save it as a new version when ready.") }} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Edit</button><Button disabled={item.status === "submitted" || bundleSubmitBusy} onClick={() => void submitBundleDraft(item)}>Submit for approval</Button><button onClick={() => setBundleDrafts(current => current.filter(draft => draft.id !== item.id))} className="min-h-9 px-2 text-xs text-[var(--rz-danger)]">Delete</button></div></div>)}</div> : <EmptyState title="No saved bundle drafts" description="Choose products above to create a seller bundle draft."/>}</Card>
          <section className={`${panel} mt-6`}><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg">Quick-start workflows</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">These use the same bundle builder that shoppers use, then wait for your approval. Suggestions use recorded complementary relationships, not co-purchase claims.</p></div></div><div className="grid gap-4 lg:grid-cols-2">{[bundle, creatorBundle].map(proposal => { const checks = checkProposal(proposal, rules, products); const ready = checks.every(check => check.passed); return <article key={proposal.id} className="rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-4"><p className="text-xs font-semibold uppercase tracking-wider text-[var(--rz-orange)]">Quick-start request</p><h3 className="mt-2 text-lg font-semibold">{proposal.name}</h3><p className="mt-2 text-sm leading-6 text-[var(--rz-muted)]">{proposal.explanation}</p><div className="my-4 flex gap-2">{proposal.items.map(item => { const product = products.find(candidate => candidate.id === item.productId); return product ? <Photo key={item.productId} src={product.imageUrl} alt={product.name} className="h-16 w-16 rounded-lg" illustrative={false}/> : null })}</div><p className="mb-3 text-xs text-[var(--rz-muted)]">{ready ? "Current policy checks pass." : "Policy review required."} {checks.filter(check => !check.passed).map(check => check.rule).join(" · ")}</p><Button disabled={copilotBusy} onClick={() => void prepareOpportunity(proposal)}>{copilotBusy ? "Preparing…" : "Ask bundle builder AI →"}</Button></article>})}</div></section>
          {copilotError && <p role="alert" className="rounded-lg bg-[var(--rz-danger-soft)] p-3 text-sm text-[var(--rz-danger)]">{copilotError}</p>}</section>}
        {(tab === "Orders" || tab === "Customers" || tab === "Feedback" || tab === "Promotions") && <SellerOperations section={tab} rules={rules} products={products} operatorToken={operatorToken} />}

        {tab === "Approvals" && <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Human approval queue</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">Approvals re-check the latest policy and current catalog stock.</p></div><div className="flex flex-wrap items-end gap-2"><label className="text-xs text-[var(--rz-muted)]">Operator token (if required)<input type="password" autoComplete="off" defaultValue={operatorToken} onBlur={event => onOperatorTokenChange(event.target.value.trim())} className="mt-1 block min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm" /></label><button onClick={() => void onRefreshRuns?.()} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Refresh</button><span className="rounded-full bg-[var(--rz-green)] px-3 py-2 text-xs text-[var(--rz-bg)]">{pending.length} awaiting review</span></div></div>
          <div className="flex flex-wrap gap-2">{runs.map(run => <button key={run.id} aria-pressed={run.id === selected?.id} onClick={() => setSelectedId(run.id)} className={`min-h-11 max-w-[260px] truncate rounded-xl border px-3 text-xs ${run.id === selected?.id ? "border-[var(--rz-orange)] font-semibold" : "border-[var(--rz-border)] text-[var(--rz-muted)]"}`}>{run.request}</button>)}</div>
          {selected ? <RunDetail key={selected.id + selected.status} run={selected} products={products} checks={selected.status === "awaiting_approval" || selected.status === "rejected_by_policy" ? checkProposal(selected.proposal, rules, products) : selected.checks} onApprove={props.onApprove} onReject={props.onReject} onRetry={props.onRetry} onEditProposal={props.onEditProposal} /> : <EmptyState title="Nothing to review" description="Send a proposal from the seller agent or the bundle studio." />}
        </section>}

        {tab === "Analytics" && <ErrorBoundary label="Analytics"><PythonInsights operatorToken={operatorToken} /><AIHubPanel operatorToken={operatorToken} onOperatorTokenChange={onOperatorTokenChange} showApprovalQueue={false} /><SellerAIHelpers products={products} rules={rules} /><DemandInsights products={products} operatorToken={operatorToken} /><LocalDemandAnalytics /></ErrorBoundary>}

        {tab === "Settings" && <section className="grid gap-5 xl:grid-cols-2"><Card className="p-5 md:p-6"><h2 className="text-lg font-semibold">Store profile & preferences</h2><p className="mt-2 text-sm text-[var(--rz-muted)]">These settings are stored in this browser. They do not change server-side policy or fulfillment configuration.</p><label className="mt-5 block text-sm">Store name<Input value={sellerStoreName} onChange={event=>setSellerStoreName(event.target.value)} className="mt-2"/></label><label className="mt-4 block text-sm">Store logo URL<Input value={sellerStoreLogoUrl} onChange={event=>setSellerStoreLogoUrl(event.target.value)} placeholder="https://…" className="mt-2"/></label><label className="mt-4 block text-sm">Store contact email or phone<Input value={sellerStoreContact} onChange={event=>setSellerStoreContact(event.target.value)} placeholder="Contact details" className="mt-2"/></label>{sellerStoreLogoUrl.startsWith("https://")&&<div className="mt-3 flex items-center gap-3 rounded-xl border border-[var(--rz-border)] p-3"><Photo src={sellerStoreLogoUrl} alt="Store logo preview" className="h-12 w-12 rounded-lg object-contain"/><span className="text-xs text-[var(--rz-muted)]">Logo preview · local preference only</span></div>}<label className="mt-4 flex items-center justify-between gap-3 text-sm">Appearance<select aria-label="Seller appearance preference" value={themeMode} onChange={event => onSetTheme(event.target.value as "light" | "dark" | "system")} className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-xs"><option value="light">Light</option><option value="dark">Dark</option><option value="system">System</option></select></label><p className="mt-3 text-xs text-[var(--rz-muted)]">Currency display: USD · current quote and checkout APIs return integer-cent USD values. Currency conversion is not available.</p><label className="mt-5 block text-sm font-medium">Low-stock alert threshold <span className="ml-2 text-xs text-[var(--rz-muted)]">{sellerLowStockThreshold} units</span><input aria-label="Low stock threshold" type="range" min="1" max="50" value={sellerLowStockThreshold} onChange={event => setSellerLowStockThreshold(Number(event.target.value))} className="mt-3 w-full accent-[var(--rz-orange-action)]"/></label><label className="mt-4 block text-sm font-medium">Reorder target <span className="ml-2 text-xs text-[var(--rz-muted)]">{sellerReorderThreshold} units</span><input aria-label="Reorder target" type="range" min="1" max="100" value={sellerReorderThreshold} onChange={event=>setSellerReorderThreshold(Number(event.target.value))} className="mt-3 w-full accent-[var(--rz-orange-action)]"/></label><div className="mt-5 border-t border-[var(--rz-border)] pt-4"><p className="text-sm font-semibold">Delivery options · preference only</p><div className="mt-3 flex flex-wrap gap-3">{["Standard","Express","Pickup"].map(option=><label key={option} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={sellerDeliveryOptions.includes(option)} onChange={event=>setSellerDeliveryOptions(current=>event.target.checked?[...current,option]:current.filter(item=>item!==option))}/>{option}</label>)}</div><p className="mt-2 text-xs text-[var(--rz-muted)]">No carrier, shipping rates or delivery promise is configured.</p></div></Card><Card className="p-5 md:p-6"><h2 className="text-lg font-semibold">AI behaviour & approvals</h2><label className="mt-4 flex items-center justify-between gap-3 text-sm">Assistant tone<select value={sellerAITone} onChange={event=>setSellerAITone(event.target.value as "concise"|"balanced"|"detailed")} className="min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-xs"><option value="concise">Concise</option><option value="balanced">Balanced</option><option value="detailed">Detailed</option></select></label><div className="mt-5 flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-semibold">Require human approval for</p><button onClick={()=>choose("Rules")} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Open default rules →</button></div><div className="mt-3 space-y-3">{[["price","Price changes"],["discount","Discounts and promotions"],["catalog-wide","Catalog-wide changes"]].map(([id,label])=><label key={id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={sellerApprovalPreferences.includes(id)} onChange={event=>setSellerApprovalPreferences(current=>event.target.checked?[...current,id]:current.filter(item=>item!==id))}/>{label}</label>)}</div><p className="mt-2 text-xs text-[var(--rz-muted)]">This is a local preference display. Server authorization and approval rules remain authoritative.</p><div className="mt-5 border-t border-[var(--rz-border)] pt-4"><label className="flex items-center justify-between gap-3 text-sm">Workspace notifications<input type="checkbox" checked={sellerNotifications} onChange={event=>setSellerNotifications(event.target.checked)}/></label><p className="mt-2 text-xs text-[var(--rz-muted)]">In-app notification delivery is not connected.</p></div><div className="mt-5 border-t border-[var(--rz-border)] pt-4"><p className="text-sm font-semibold">Dashboard widgets</p><p className="mt-1 text-[10px] text-[var(--rz-muted)]">Visibility preferences only; widget reordering is not connected.</p><div className="mt-3 space-y-2">{["attention","approvals","catalog"].map(widget=><label key={widget} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={sellerDashboardWidgets.includes(widget)} onChange={event=>setSellerDashboardWidgets(current=>event.target.checked?[...current,widget]:current.filter(item=>item!==widget))}/>{widget[0].toUpperCase()+widget.slice(1)}</label>)}</div></div></Card><Card className="p-5 md:p-6"><h2 className="text-lg font-semibold">Connections</h2><div className="mt-4 space-y-3"><div className="rounded-xl border border-[var(--rz-border)] p-3"><p className="text-sm font-medium">Catalog API</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{persisted?"Connected catalog API response received":"Using local catalog fallback; API connection not confirmed"}</p></div><div className="rounded-xl border border-[var(--rz-border)] p-3"><p className="text-sm font-medium">AI provider</p><p className="mt-1 text-xs text-[var(--rz-muted)]">Provider status is not independently verified here. Credentials remain server-side and are never displayed.</p></div><div className="rounded-xl border border-[var(--rz-border)] p-3"><p className="text-sm font-medium">Seller authorization</p><p className="mt-1 text-xs text-[var(--rz-muted)]">This prototype has no production merchant sign-in. Server authorization remains mandatory.</p></div></div></Card><Card className="p-5 md:p-6"><h2 className="text-lg font-semibold">Data controls</h2><p className="mt-2 text-sm text-[var(--rz-muted)]">Sample-data reset is unavailable because there is no authenticated safe reset endpoint. Export the seller preferences stored in this browser.</p><Button className="mt-4" onClick={exportSellerSettings}>Export seller settings</Button><p className="mt-4 rounded-xl bg-[var(--rz-warning-soft)] p-3 text-xs text-[var(--rz-warning)]">Do not use the local database reset script against a shared or production database.</p></Card></section>}
        {tab === "Rules" && <div className="mb-6"><section className={panel}><h2 className="text-lg">What-if discount simulator</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">Preview only. Uses the existing policy engine and does not change prices or publish a bundle.</p><div className="mt-4 grid gap-4 md:grid-cols-[1fr_2fr]"><label className="text-sm">Example scenario<select value={previewTemplate} onChange={event => setPreviewTemplate(event.target.value as "remote" | "creator")} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"><option value="remote">Remote-work essentials</option><option value="creator">Creator starter kit</option></select></label><label className="text-sm">Discount preview: {whatIfDiscount}%<input type="range" min="0" max={rules.maxDiscountPct} value={whatIfDiscount} onChange={event => setWhatIfDiscount(Number(event.target.value))} className="mt-3 w-full accent-[var(--rz-orange)]"/></label></div><div className="mt-4 grid gap-2 sm:grid-cols-2">{previewDiscountChecks.map(check => <div key={check.rule} className="rounded-lg border border-[var(--rz-border)] p-3"><p className={`text-sm font-semibold ${check.passed ? "text-[var(--rz-success)]" : "text-[var(--rz-danger)]"}`}>{check.passed ? "PASS" : "BLOCKED"} · {check.rule}</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{check.detail}</p></div>)}</div></section></div>}
        {tab === "Rules" && <section className="space-y-6"><div className="grid gap-6 xl:grid-cols-[.8fr_1.2fr]"><section className={panel}><h2 className="text-xl font-semibold">Commercial guardrails</h2><p className="mt-2 text-sm leading-6 text-[var(--rz-muted)]">These rules apply to all new bundle proposals across the catalog. Approvals always revalidate the active rules.</p><div className="mt-6 space-y-5"><label className="block text-sm">Minimum margin · 0–95%<input type="number" min="0" max="95" step="0.5" aria-label="Minimum margin percent" value={Number.isNaN(draft.minMarginPct) ? "" : draft.minMarginPct} onChange={event => { setSaved(false); setDraft(current => ({ ...current, minMarginPct: event.target.value === "" ? NaN : Number(event.target.value) })) }} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"/></label><label className="block text-sm">Maximum discount · 0–90%<input type="number" min="0" max="90" step="0.5" aria-label="Maximum discount percent" value={Number.isNaN(draft.maxDiscountPct) ? "" : draft.maxDiscountPct} onChange={event => { setSaved(false); setDraft(current => ({ ...current, maxDiscountPct: event.target.value === "" ? NaN : Number(event.target.value) })) }} className="mt-2 min-h-11 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3"/></label></div><div className="mt-6 border-t border-[var(--rz-border)] pt-5"><h3 className="text-sm font-semibold">Bundle discount tiers · seller-configured</h3><p className="mt-1 text-xs leading-5 text-[var(--rz-muted)]">A tier matches distinct product count and category mix. The server caps it by maximum discount and rejects it if minimum margin fails. No tiers means no bundle discount.</p><div className="mt-3 space-y-2">{(draft.bundleDiscountTiers ?? []).map((tier, index) => <div key={tier.id} className="grid gap-2 rounded-xl border border-[var(--rz-border)] p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"><p className="text-xs text-[var(--rz-muted)] sm:col-span-4">{tier.id}</p><p className="text-xs">{tier.minItemCount}+ products</p><p className="text-xs">{tier.minCategoryCount}+ categories</p><p className="text-xs">{tier.discountPct}% requested discount</p><button aria-label={`Remove bundle discount tier ${index + 1}`} onClick={() => { setSaved(false); setDraft(current => ({ ...current, bundleDiscountTiers: (current.bundleDiscountTiers ?? []).filter(item => item.id !== tier.id) })) }} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-2 text-xs">Remove</button></div>)}</div><div className="mt-3 grid gap-2 sm:grid-cols-4"><label className="text-xs">Min. products<input aria-label="Tier minimum product count" type="number" min="2" max="20" value={tierMinItems} onChange={event => setTierMinItems(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2"/></label><label className="text-xs">Min. categories<input aria-label="Tier minimum category count" type="number" min="1" max="20" value={tierMinCategories} onChange={event => setTierMinCategories(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2"/></label><label className="text-xs">Discount %<input aria-label="Tier discount percentage" type="number" min="0" max="90" step="0.5" value={tierDiscount} onChange={event => setTierDiscount(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-2"/></label><button onClick={addBundleTier} disabled={(draft.bundleDiscountTiers ?? []).length >= 20 || !tierMinItems || !tierMinCategories || !tierDiscount || !Number.isInteger(Number(tierMinItems)) || Number(tierMinItems) < 2 || Number(tierMinItems) > 20 || !Number.isInteger(Number(tierMinCategories)) || Number(tierMinCategories) < 1 || Number(tierMinCategories) > Number(tierMinItems) || !Number.isFinite(Number(tierDiscount)) || Number(tierDiscount) < 0 || Number(tierDiscount) > 90} className="mt-4 min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Add tier</button></div></div>{invalidRules && <p role="alert" className="mt-4 text-sm text-[var(--rz-danger)]">Check margin, maximum discount and each seller tier. Tier product count must be at least 2 and category count cannot exceed product count.</p>}<p className="mt-5 rounded-xl bg-[var(--rz-bg)] p-3 text-xs text-[var(--rz-muted)]">Scope: all new bundle proposals and all subsequent approval decisions. Existing published bundles are not retroactively withdrawn.</p><Button disabled={invalidRules || JSON.stringify(draft) === JSON.stringify(rules)} onClick={() => { setSaveError(""); setConfirm(true) }} className="mt-6">Review rule changes →</Button>{saved && <p role="status" className="mt-4 text-sm text-[var(--rz-success)]">Rules saved {persisted ? "to the connected database" : "in this browser session"}.</p>}{saveError && <p role="alert" className="mt-4 text-sm text-[var(--rz-danger)]">{saveError}</p>}</section>

          <section className={panel}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">What would this change block?</h2><p className="mt-2 text-sm text-[var(--rz-muted)]">Preview uses the existing `checkProposal` policy engine; no duplicate rule logic.</p></div><select aria-label="Select a proposal to preview" value={previewTemplate} onChange={event => setPreviewTemplate(event.target.value as "remote" | "creator")} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] px-3 text-sm"><option value="remote">Remote-work bundle</option><option value="creator">Creator starter kit</option></select></div><div className="mt-5 space-y-3">{proposedPreviewChecks.map(check => { const before = currentPreviewChecks.find(item => item.rule === check.rule); const changedToBlocked = Boolean(before?.passed && !check.passed); return <div key={check.rule} className="rounded-xl border border-[var(--rz-border)] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{check.rule === "Margin" ? "Commercial margin" : check.rule}</p><span className={`text-xs font-semibold ${check.passed ? "text-[var(--rz-success)]" : "text-[var(--rz-danger)]"}`}>{check.passed ? "PASS" : "BLOCKED"}</span></div><p className="mt-1 text-xs text-[var(--rz-muted)]">Current: {before?.passed ? "Pass" : "Blocked"} · Proposed: {check.passed ? "Pass" : "Blocked"}</p>{changedToBlocked && <p className="mt-1 text-xs font-medium text-[var(--rz-danger)]">This rule change would block the selected proposal.</p>}<p className="mt-1 text-xs text-[var(--rz-muted)]">{check.rule === "Margin" ? (check.passed ? "Commercial margin guardrail passes." : "Commercial margin guardrail would block publication.") : check.detail}</p></div>})}</div><div className="mt-6 border-t border-[var(--rz-border)] pt-5"><label className="block text-sm">Discount scenario: {whatIfDiscount}%<input type="range" min="0" max="90" value={whatIfDiscount} onChange={event => setWhatIfDiscount(Number(event.target.value))} className="mt-3 w-full accent-[var(--rz-orange)]"/></label><div className="mt-3 flex flex-wrap gap-2">{previewDiscountChecks.map(check => <span key={check.rule} className={`rounded-full px-3 py-2 text-xs ${check.passed ? "bg-[var(--rz-green-soft)] text-[var(--rz-success)]" : "bg-[var(--rz-danger-soft)] text-[var(--rz-danger)]"}`}>{check.rule}: {check.passed ? "Pass" : "Blocked"}</span>)}</div></div></section></div></section>}
      </div>
    </main>

    {commandOpen && <Modal title="Seller command center" onClose={() => !commandBusy && setCommandOpen(false)}><p className="mb-3 text-xs text-[var(--rz-muted)]">Describe a read-only query or a change to prepare for human approval. Commands never write prices or stock directly.</p><form onSubmit={event => { event.preventDefault(); void previewCommand() }} className="flex gap-2"><Input value={commandText} onChange={event => { setCommandText(event.target.value); setCommandPreview(null) }} placeholder="restock mice under 5 by 20" className="min-w-0 flex-1"/><Button type="submit">Preview</Button></form><div className="mt-3 grid gap-2 sm:grid-cols-2">{[["Find low stock", "restock mice under 15 by 40"], ["Check thin margins", "show products with margin below 35%"], ["Plan a discount", "discount headphones 10%"], ["Big recent orders", "orders from last week over $200"], ["Answer bad reviews", "draft replies to 1-star reviews"]].map(([label, command]) => <button key={command} type="button" onClick={() => void previewCommand(command)} className="rounded-lg border border-[var(--rz-border)] p-2 text-left text-xs"><strong className="block">{label}</strong><span className="text-[var(--rz-muted)]">{command}</span></button>)}</div>{pinnedCommands.length > 0 && <div className="mt-3"><p className="mb-2 text-[10px] uppercase tracking-wider text-[var(--rz-muted)]">Pinned commands</p><div className="flex flex-wrap gap-2">{pinnedCommands.map(command=><button key={command} onClick={()=>void previewCommand(command)} className="min-h-8 rounded-full border border-[var(--rz-orange)]/50 px-3 text-[10px]">{command}</button>)}</div></div>}{recentCommands.length > 0 && <div className="mt-3"><p className="mb-2 text-[10px] uppercase tracking-wider text-[var(--rz-muted)]">Recent commands</p><div className="flex flex-wrap gap-2">{recentCommands.map(command => <span key={command} className="inline-flex items-center gap-1 rounded-full border border-[var(--rz-border)] pl-3"><button onClick={() => void previewCommand(command)} className="min-h-8 text-[10px]">{command}</button><button aria-label={`Pin ${command}`} onClick={()=>setPinnedCommands(current=>current.includes(command)?current.filter(item=>item!==command):[...current,command].slice(-8))} className="min-h-8 px-2 text-[10px]">{pinnedCommands.includes(command)?"★":"☆"}</button></span>)}</div></div>}{commandPreview && <section className="mt-5 rounded-xl border border-[var(--rz-border)] bg-[var(--rz-bg)] p-4"><h3 className="font-semibold">{commandPreview.title}</h3><p className="mt-2 text-sm leading-6 text-[var(--rz-muted)]">{commandPreview.summary}</p>{commandPreview.kind === "restock" && <div className="mt-4 space-y-2">{commandPreview.products.map(item => <div key={item.product.id} className="flex items-center justify-between gap-3 text-xs"><span>{item.product.name}</span><strong>{item.before} → {item.after} units</strong></div>)}</div>}{commandPreview.kind === "discount" && <div className="mt-4 space-y-2">{commandPreview.products.map(item => <div key={item.product.id} className="rounded-lg border border-[var(--rz-border)] p-3 text-xs"><strong>{item.product.name}</strong><div className="mt-2 flex flex-wrap justify-between gap-2"><span>Requested discount {item.requestedDiscountPct}% · not applied</span><span>Estimated margin {item.beforeMarginPct.toFixed(1)}% → {item.afterMarginPct.toFixed(1)}%</span></div></div>)}</div>}{commandPreview.kind === "margin" && <div className="mt-4 max-h-56 space-y-2 overflow-y-auto">{commandPreview.products.map(item => <div key={item.product.id} className="flex justify-between gap-3 text-xs"><span>{item.product.name}</span><strong>{item.marginPct.toFixed(1)}%</strong></div>)}</div>}{commandPreview.kind === "orders" && <div className="mt-4 max-h-56 space-y-2 overflow-y-auto">{commandPreview.orders.map(order=><div key={order.id} className="flex flex-wrap justify-between gap-3 border-b border-[var(--rz-border)] pb-2 text-xs"><span>{order.id} · {order.status.replaceAll("_"," ")}<span className="block text-[10px] text-[var(--rz-muted)]">{new Date(order.createdAt).toLocaleString()}</span></span><strong>{money(order.totalCents)}</strong></div>)}{!commandPreview.orders.length&&<p className="text-xs text-[var(--rz-muted)]">No orders matched the query.</p>}</div>}{commandPreview.kind === "reviews" && <div className="mt-4 max-h-64 space-y-3 overflow-y-auto">{commandPreview.reviews.map(review=><article key={review.id} className="rounded-lg border border-[var(--rz-border)] p-3 text-xs"><p className="font-semibold">{review.title} · {review.customer}</p><p className="mt-1 text-[var(--rz-muted)]">{review.body}</p><p className="mt-2 font-medium">Draft reply</p><p className="mt-1">{review.draftReply}</p></article>)}{!commandPreview.reviews.length&&<p className="text-xs text-[var(--rz-muted)]">No one-star review records matched.</p>}</div>}{commandPreview.requiresApproval && <p className="mt-4 rounded-lg bg-[var(--rz-warning-soft)] p-3 text-xs text-[var(--rz-warning)]">This is a preview only. Nothing is sent or changed here; open the matching page to make the change and approve it.</p>}<div className="mt-4 flex flex-wrap gap-2"><Button disabled={commandBusy || commandPreview.kind === "unsupported" || (commandPreview.kind === "restock" || commandPreview.kind === "discount") && commandPreview.products.length === 0} onClick={() => void runCommand()}>{commandBusy ? "Working…" : commandPreview.kind === "margin" ? "Keep results" : commandPreview.kind === "orders" ? "Open orders" : commandPreview.kind === "reviews" ? "Open feedback" : commandPreview.kind === "restock" ? "Open today’s actions" : commandPreview.kind === "discount" ? "Open promotions" : "Unavailable"}</Button><button onClick={() => setCommandPreview(null)} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Clear preview</button></div></section>}</Modal>}
    {confirm && <Modal title="Confirm commercial rule changes" onClose={() => !savingRules && setConfirm(false)}><p className="my-5 text-sm">Minimum margin: {rules.minMarginPct}% → {draft.minMarginPct}%<br/>Maximum discount: {rules.maxDiscountPct}% → {draft.maxDiscountPct}%<br/>Bundle discount tiers: {rules.bundleDiscountTiers?.length ?? 0} → {draft.bundleDiscountTiers?.length ?? 0}</p><p className="mb-6 text-sm text-[var(--rz-muted)]">Scope: all new bundle proposals. Every approval will re-check the latest saved policy.</p>{saveError && <p role="alert" className="mb-4 text-sm text-[var(--rz-danger)]">{saveError}</p>}<div className="flex flex-wrap gap-3"><button disabled={savingRules} onClick={() => setConfirm(false)} className="min-h-11 rounded-lg border border-[var(--rz-border)] px-4 text-sm">Cancel</button><Button disabled={savingRules || invalidRules} onClick={() => void saveRules()}>{savingRules ? "Saving…" : "Confirm & save rules"}</Button></div></Modal>}

    {edit && <Drawer title={editMode === "stock" ? `Quick stock adjustment · ${edit.name}` : `Edit catalog record · ${edit.name}`} onClose={() => !saving && setEdit(null)}><p className="mb-5 text-sm text-[var(--rz-muted)]">{editMode === "stock" ? "Adjust on-hand stock only. Reserved units and days cover are not available in the supplied data." : "Price changes update the shared catalog. Use Adjust stock to change quantities."}</p><div className="space-y-4">{editMode === "catalog" && <label className="flex items-center justify-between gap-4 text-sm">Retail price · USD<input aria-label="Retail price" type="number" min="5" max="2500" step=".01" value={price} onChange={event => setPrice(event.target.value)} className="min-h-11 w-32 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"/></label>}{editMode === "stock" && <label className="flex items-center justify-between gap-4 text-sm">On-hand stock · units<input aria-label="Stock units" type="number" min="0" max="999" value={stock} onChange={event => setStock(event.target.value)} className="min-h-11 w-32 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3"/></label>}</div>{invalidProduct && <p className="mt-4 text-sm text-[var(--rz-danger)]">{editMode === "stock" ? "Stock must be a whole number from 0–999." : "Price must be $5–$2,500."}</p>}{editError && <p role="alert" className="mt-4 text-sm text-[var(--rz-danger)]">{editError}</p>}<Button disabled={invalidProduct || saving} className="mt-6" onClick={async () => { setSaving(true); setEditError(null); const nextPrice = editMode === "stock" ? edit.priceCents : Math.round(+price * 100); const error = await props.onEditProduct(edit.id, nextPrice, +stock); setSaving(false); if (error) setEditError(error); else setEdit(null) }}>{saving ? "Saving…" : editMode === "stock" ? "Save stock adjustment" : "Save catalog changes"}</Button></Drawer>}
  </div>
}
