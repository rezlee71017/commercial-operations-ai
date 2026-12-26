"use client"

import { useEffect, useMemo, useState } from "react"
import { usePersistedState } from "../../hooks/usePersistedState"
import type { MerchantProduct, Rules } from "../../types"
import { QuoteCard } from "./QuoteDesk"
import { money } from "../../data/api"
import { quoteRequestsRepository, returnRequestsRepository, type LocalQuoteRequest, type LocalReturnRequest } from "../../data/local-commerce"
import { seedReviews, type SampleReview } from "../../data/sample-feedback"
import { withOperatorToken } from "@/core/operator-auth-client"
import { Badge, Button, Card, EmptyState, Input, Modal, Table } from "../shared/UI"

type OrderLine = { productId: string; productName?: string; qty: number; unitPriceCents: number }
type Order = { id: string; status: string; subtotalCents: number; totalCents: number; discountPct: number; createdAt: string; isSynthetic: boolean; source?: string; items: OrderLine[] }
type Review = SampleReview
type Promotion = { id: string; name: string; productIds: string[]; discountPct: number; startsAt: string; endsAt: string; status: "draft"|"scheduled"|"paused"; isSynthetic: false }
type QuoteRequest = LocalQuoteRequest
type ReturnRequest = { id: string; orderId: string; productIds: string[]; reason: string; status: "requested"|"reviewing"|"approved"|"rejected"; createdAt: string; isSynthetic: false }
type Customer = { id: string; name: string; email: string; segment: "New"|"Loyal"|"VIP"|"At risk"; lifetimeValueCents: number; orderCount: number; lastOrder: string; isSynthetic: true }

const seedCustomers: Customer[] = [
  { id:"cu-001", name:"Jordan M.", email:"jordan@example.test", segment:"VIP", lifetimeValueCents:68400, orderCount:7, lastOrder:"2026-11-28", isSynthetic:true },
  { id:"cu-002", name:"Taylor R.", email:"taylor@example.test", segment:"Loyal", lifetimeValueCents:31900, orderCount:4, lastOrder:"2026-11-26", isSynthetic:true },
  { id:"cu-003", name:"Casey L.", email:"casey@example.test", segment:"New", lifetimeValueCents:12900, orderCount:1, lastOrder:"2026-11-23", isSynthetic:true },
  { id:"cu-004", name:"Morgan K.", email:"morgan@example.test", segment:"At risk", lifetimeValueCents:45200, orderCount:5, lastOrder:"2026-09-11", isSynthetic:true },
  { id:"cu-005", name:"Alex P.", email:"alex@example.test", segment:"Loyal", lifetimeValueCents:27600, orderCount:3, lastOrder:"2026-11-18", isSynthetic:true },
]

function isReviewList(value: unknown): value is Review[] { return Array.isArray(value) && value.every(item => item && typeof item.id === "string" && typeof item.productId === "string" && Number.isInteger(item.rating) && item.rating >= 1 && item.rating <= 5 && ["new","replied","flagged","archived"].includes(item.status) && item.isSynthetic === true) }
function isPromotionList(value: unknown): value is Promotion[] { return Array.isArray(value) && value.every(item => item && typeof item.id === "string" && typeof item.name === "string" && Array.isArray(item.productIds) && Number.isFinite(item.discountPct) && ["draft","scheduled","paused"].includes(item.status) && item.isSynthetic === false) }
function readShared<T>(key: string): T[] {
  if (key === "quote-requests") return quoteRequestsRepository.list() as T[]
  if (key === "returns") return returnRequestsRepository.list() as T[]
  return []
}
function writeShared<T>(key: string, items: T[]) {
  if (key === "quote-requests") quoteRequestsRepository.save(items as unknown as LocalQuoteRequest[])
  if (key === "returns") returnRequestsRepository.save(items as unknown as LocalReturnRequest[])
}
function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows.map(row=>row.map(value=>`"${String(value).replace(/"/g,'""')}"`).join(",")).join("\r\n")
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}))
  const anchor=document.createElement("a");anchor.href=url;anchor.download=filename;anchor.click();URL.revokeObjectURL(url)
}

function parseOrders(value: unknown): Order[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((raw): Order[] => {
    if (!raw || typeof raw !== "object") return []
    const o = raw as Record<string, unknown>
    if (typeof o.id !== "string" || typeof o.status !== "string" || !Number.isInteger(o.totalCents) || !Number.isInteger(o.subtotalCents) || typeof o.createdAt !== "string") return []
    const items = Array.isArray(o.items) ? o.items.flatMap((item): OrderLine[] => {
      if (!item || typeof item !== "object") return []
      const line = item as Record<string, unknown>
      if (typeof line.productId !== "string" || !Number.isInteger(line.qty) || !Number.isInteger(line.unitPriceCents)) return []
      return [{ productId: line.productId, productName: typeof line.productName === "string" ? line.productName : line.productId, qty: Number(line.qty), unitPriceCents: Number(line.unitPriceCents) }]
    }) : []
    return [{ id:o.id, status:o.status, subtotalCents:Number(o.subtotalCents), totalCents:Number(o.totalCents), discountPct:typeof o.discountPct === "number" ? o.discountPct : 0, createdAt:o.createdAt, isSynthetic:o.isSynthetic === true, source:typeof o.source === "string" ? o.source : undefined, items }]
  })
}

export default function SellerOperations({ section, products, rules, operatorToken, onSubmitRequest }: { rules: Rules; section: "Orders"|"Customers"|"Feedback"|"Promotions"; products: MerchantProduct[]; operatorToken: string; onSubmitRequest: (request: string) => Promise<void>|void }) {
  const [orders, setOrders] = useState<Order[]>([])
  const [ordersError, setOrdersError] = useState("")
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [reload, setReload] = useState(0)
  const [selectedOrder, setSelectedOrder] = useState<Order|null>(null)
  const [orderFilter, setOrderFilter] = useState("all")
  const [subView, setSubView] = useState<"orders"|"quotes"|"returns">("orders")
  const [quotes, setQuotes] = useState<QuoteRequest[]>([])
  const [returns, setReturns] = useState<ReturnRequest[]>([])
  const [customers] = useState(seedCustomers)
  const [reviews, setReviews] = usePersistedState<Review[]>("sellerReviews", seedReviews, isReviewList)
  const [promotions, setPromotions] = usePersistedState<Promotion[]>("sellerPromotions", [], isPromotionList)
  const [reviewFilter, setReviewFilter] = useState("all")
  const [reviewQuery, setReviewQuery] = useState("")
  const [customerQuery, setCustomerQuery] = useState("")
  const [promotionName, setPromotionName] = useState("")
  const [promotionProducts, setPromotionProducts] = useState<string[]>([])
  const [promotionDiscount, setPromotionDiscount] = useState("10")
  const [promotionStart, setPromotionStart] = useState("")
  const [promotionEnd, setPromotionEnd] = useState("")
  const [promotionNotice, setPromotionNotice] = useState("")

  const refreshOrders = () => setReload(value => value + 1)
  useEffect(() => {
    if (section !== "Orders") return
    const controller = new AbortController()
    let active = true
    queueMicrotask(() => { if (active) { setOrdersLoading(true); setOrdersError("") } })
    fetch("/api/operator/orders?limit=200", { headers: withOperatorToken({ Accept:"application/json" }, operatorToken), cache:"no-store", signal:controller.signal })
      .then(async response => {
        const body: unknown = await response.json().catch(() => null)
        if (!response.ok) throw new Error(typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : `Orders could not be loaded (${response.status}).`)
        const list = typeof body === "object" && body !== null && "orders" in body ? (body as {orders:unknown}).orders : []
        if (active) setOrders(parseOrders(list))
      })
      .catch(error => { if (active && !controller.signal.aborted) setOrdersError(error instanceof Error ? error.message : "Orders could not be loaded.") })
      .finally(() => { if (active) setOrdersLoading(false) })
    return () => { active = false }
  }, [section, operatorToken, reload])

  useEffect(() => {
    if (section !== "Orders") return
    const refresh = () => { setQuotes(readShared<QuoteRequest>("quote-requests")); setReturns(readShared<ReturnRequest>("returns")) }
    refresh(); window.addEventListener("rezalee:data-change", refresh)
    return () => window.removeEventListener("rezalee:data-change", refresh)
  }, [section])

  const filteredOrders = useMemo(() => orders.filter(order => orderFilter === "all" || order.status.toLowerCase() === orderFilter), [orders, orderFilter])
  const filteredCustomers = customers.filter(customer => `${customer.name} ${customer.email} ${customer.segment}`.toLowerCase().includes(customerQuery.toLowerCase()))
  const filteredReviews = reviews.filter(review => (reviewFilter === "all" || review.status === reviewFilter) && `${review.title} ${review.body} ${review.customer} ${review.productId}`.toLowerCase().includes(reviewQuery.toLowerCase()))
  const selectedProducts = products.filter(product => promotionProducts.includes(product.id))
  const promotionValid = Boolean(promotionName.trim().length > 1 && selectedProducts.length > 0 && Number.isFinite(Number(promotionDiscount)) && Number(promotionDiscount) > 0 && Number(promotionDiscount) <= 90 && promotionStart && promotionEnd && promotionEnd >= promotionStart)
  const marginPreview = selectedProducts.map(product => { const requestedPrice = Math.round(product.priceCents * (100 - Number(promotionDiscount)) / 100); return { product, margin: !product.isSynthetic && requestedPrice > 0 ? (requestedPrice - product.costCents) / requestedPrice * 100 : null } })
  const createPromotion = () => {
    if (!promotionValid) return
    const record: Promotion = { id:`promotion-${Date.now()}`, name:promotionName.trim(), productIds:promotionProducts, discountPct:Number(promotionDiscount), startsAt:new Date(`${promotionStart}T00:00:00`).toISOString(), endsAt:new Date(`${promotionEnd}T23:59:59`).toISOString(), status:"draft", isSynthetic:false }
    setPromotions(current => [record, ...current]); setPromotionName(""); setPromotionProducts([]); setPromotionNotice("Saved as a local draft. It does not change customer prices or checkout totals.")
  }
  const saveReply = (review: Review) => setReviews(current => current.map(item => item.id === review.id ? { ...item, status:"replied", replyDraft:review.replyDraft } : item))

  if (section === "Orders") return <section className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Orders & service requests</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">Orders come from the operator API. Quote and return requests created in this browser are shared locally with this workspace.</p></div><Button onClick={refreshOrders}>Refresh orders</Button></div>
    <div className="flex flex-wrap gap-2">{([ ["orders","Orders"],["quotes","Quote requests"],["returns","Returns"] ] as const).map(([id,label]) => <button key={id} onClick={() => setSubView(id)} aria-pressed={subView===id} className={`min-h-10 rounded-full border px-4 text-xs ${subView===id ? "border-[var(--rz-orange)] bg-[var(--rz-orange-soft)] text-[var(--rz-orange)]" : "border-[var(--rz-border)] text-[var(--rz-muted)]"}`}>{label}{id==="quotes" && quotes.length>0 ? ` · ${quotes.length}` : id==="returns" && returns.length>0 ? ` · ${returns.length}` : ""}</button>)}</div>
    {subView === "orders" && <><div className="grid gap-3 sm:grid-cols-3"><Card className="p-4"><p className="text-xs text-[var(--rz-muted)]">Orders loaded</p><p className="mt-2 text-2xl font-semibold">{orders.length}</p></Card><Card className="p-4"><p className="text-xs text-[var(--rz-muted)]">Preview checkouts</p><p className="mt-2 text-2xl font-semibold">{orders.filter(order=>order.source==="demo-customer-checkout").length}</p></Card><Card className="p-4"><p className="text-xs text-[var(--rz-muted)]">Recorded statuses</p><p className="mt-2 text-2xl font-semibold">{new Set(orders.map(order=>order.status)).size}</p></Card></div><div className="grid gap-2 sm:grid-cols-4">{[...new Set(orders.map(order=>order.status.toLowerCase()))].slice(0,4).map(status=><Card key={status} className="p-3"><p className="text-[10px] capitalize text-[var(--rz-muted)]">{status.replaceAll("_"," ")}</p><p className="mt-1 text-xl font-semibold">{orders.filter(order=>order.status.toLowerCase()===status).length}</p></Card>)}</div><p className="text-xs text-[var(--rz-muted)]">Order status changes and bulk updates are not available because the current API exposes read-only order records.</p><div className="flex flex-wrap items-center justify-between gap-3"><label className="text-xs text-[var(--rz-muted)]">Status<select value={orderFilter} onChange={event=>setOrderFilter(event.target.value)} className="ml-2 min-h-10 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-xs"><option value="all">All statuses</option>{[...new Set(orders.map(order=>order.status.toLowerCase()))].map(status=><option key={status} value={status}>{status.replaceAll("_"," ")}</option>)}</select></label><span className="text-xs text-[var(--rz-muted)]">{filteredOrders.length} results</span></div>{ordersLoading ? <p role="status" className="text-sm text-[var(--rz-muted)]">Loading order records…</p> : ordersError ? <EmptyState title="Orders unavailable" description={ordersError}>Provide an authorized operator token in Approvals, then retry.</EmptyState> : filteredOrders.length ? <div className="overflow-x-auto rounded-2xl border border-[var(--rz-border)]"><Table className="min-w-[760px]"><thead><tr className="border-b border-[var(--rz-border)] text-left text-xs text-[var(--rz-muted)]">{["Order","Date","Status","Items","Total","Source"].map(label=><th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody>{filteredOrders.map(order=><tr key={order.id} className="border-b border-[var(--rz-border)] last:border-0"><td className="px-4 py-3"><button onClick={()=>setSelectedOrder(order)} className="font-medium text-[var(--rz-orange)] underline">{order.id.slice(0,18)}</button></td><td className="px-4 py-3 text-xs">{new Date(order.createdAt).toLocaleString()}</td><td className="px-4 py-3"><Badge>{order.status==="demo_confirmed"?"Preview confirmed":order.status.replaceAll("_"," ")}</Badge></td><td className="px-4 py-3">{order.items.reduce((sum,line)=>sum+line.qty,0)}</td><td className="px-4 py-3 font-semibold">{money(order.totalCents)}</td><td className="px-4 py-3 text-xs">{order.isSynthetic?"History record":order.source==="demo-customer-checkout"?"Preview checkout":order.source??"Recorded"}</td></tr>)}</tbody></Table></div> : <EmptyState title="No orders found" description="No matching order records are available from the current operator endpoint."/>}</>}
    {subView === "quotes" && (quotes.length ? <div className="space-y-3">{quotes.map(quote => <QuoteCard key={quote.id} quote={quote} products={products} rules={rules} onUpdate={patch => { const next = quotes.map(item => item.id === quote.id ? { ...item, ...patch } : item); setQuotes(next); writeShared("quote-requests", next) }} />)}</div> : <EmptyState title="No quote requests" description="Requests from the store’s Bulk price button appear here." />)}
    {subView === "returns" && (returns.length ? <div className="space-y-3">{returns.map(item=><Card key={item.id} className="p-4"><div className="flex flex-wrap justify-between gap-2"><strong>Return request · {item.orderId}</strong><Badge>{item.status}</Badge></div><p className="mt-2 text-sm">{item.reason}</p><p className="mt-2 text-xs text-[var(--rz-muted)]">{item.productIds.join(", ")} · {new Date(item.createdAt).toLocaleString()}</p><div className="mt-3 flex gap-2">{(["requested","reviewing","approved","rejected"] as const).map(status=><button key={status} onClick={()=>{const next=returns.map(row=>row.id===item.id?{...row,status}:row);setReturns(next);writeShared("returns",next)}} className={`min-h-9 rounded-lg border px-3 text-xs ${item.status===status?"border-[var(--rz-orange)] text-[var(--rz-orange)]":"border-[var(--rz-border)]"}`}>{status}</button>)}</div><p className="mt-2 text-[10px] text-[var(--rz-muted)]">Local preview request · no carrier or refund action is triggered.</p></Card>)}</div> : <EmptyState title="No return requests" description="Customer return requests created in the account preview will appear here."/>)}
    {selectedOrder && <Modal title={`Order ${selectedOrder.id}`} onClose={()=>setSelectedOrder(null)}><div className="space-y-3"><p className="text-sm">Status: <strong>{selectedOrder.status.replaceAll("_"," ")}</strong></p><p className="text-xs text-[var(--rz-muted)]">{new Date(selectedOrder.createdAt).toLocaleString()} · {selectedOrder.isSynthetic?"History record":selectedOrder.source==="demo-customer-checkout"?"Preview checkout":"Recorded checkout"}</p><ol className="space-y-3 border-l border-[var(--rz-border)] pl-4 text-xs"><li><strong>Order recorded</strong><span className="ml-2 text-[var(--rz-muted)]">{new Date(selectedOrder.createdAt).toLocaleString()}</span></li><li><strong>Current status</strong><span className="ml-2 text-[var(--rz-muted)]">{selectedOrder.status.replaceAll("_"," ")}</span></li></ol><p className="text-[10px] text-[var(--rz-muted)]">Status transition history is not available from the current order API.</p>{selectedOrder.items.map(item=><div key={item.productId} className="flex justify-between gap-3 border-t border-[var(--rz-border)] py-2 text-sm"><span>{item.productName} × {item.qty}</span><strong>{money(item.unitPriceCents*item.qty)}</strong></div>)}<div className="flex justify-between border-t border-[var(--rz-border)] pt-3"><span>Total</span><strong>{money(selectedOrder.totalCents)}</strong></div></div></Modal>}
  </section>

  if (section === "Customers") return <section className="space-y-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">Customer segments</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">Customer identity and lifetime value are not available in the current API. These profiles are illustrative only.</p></div><Button onClick={()=>downloadCsv("rezalee-customers.csv",[["id","name","email","segment","lifetimeValueCents","orderCount","lastOrder"],...customers.map(customer=>[customer.id,customer.name,customer.email,customer.segment,String(customer.lifetimeValueCents),String(customer.orderCount),customer.lastOrder])])} className="border border-[var(--rz-border)] bg-[var(--rz-surface)] text-[var(--rz-text)]">Export CSV</Button></div><Input value={customerQuery} onChange={event=>setCustomerQuery(event.target.value)} placeholder="Search customer or segment…"/><div className="grid gap-3 sm:grid-cols-4">{(["New","Loyal","VIP","At risk"] as const).map(segment=><Card key={segment} className="p-4"><p className="text-xs text-[var(--rz-muted)]">{segment}</p><p className="mt-2 text-2xl font-semibold">{customers.filter(c=>c.segment===segment).length}</p></Card>)}</div><div className="overflow-x-auto rounded-2xl border border-[var(--rz-border)]"><Table className="min-w-[760px]"><thead><tr className="border-b border-[var(--rz-border)] text-left text-xs text-[var(--rz-muted)]">{["Customer","Segment","Orders","Lifetime value","Last order","Data"].map(label=><th key={label} className="px-4 py-3">{label}</th>)}</tr></thead><tbody>{filteredCustomers.map(customer=><tr key={customer.id} className="border-b border-[var(--rz-border)] last:border-0"><td className="px-4 py-3"><strong>{customer.name}</strong><span className="block text-xs text-[var(--rz-muted)]">{customer.email}</span></td><td className="px-4 py-3"><Badge>{customer.segment}</Badge></td><td className="px-4 py-3">{customer.orderCount}</td><td className="px-4 py-3">{money(customer.lifetimeValueCents)}</td><td className="px-4 py-3">{customer.lastOrder}</td></tr>)}</tbody></Table></div><p className="text-xs text-[var(--rz-muted)]">Customer data shown here is illustrative and must not be used for business decisions.</p></section>

  if (section === "Feedback") return <section className="space-y-5"><div><h2 className="text-xl font-semibold">Customer feedback</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">Illustrative feedback records are shown here. Replies are local drafts and are not sent to customers.</p></div><div className="flex flex-wrap gap-3"><Input value={reviewQuery} onChange={event=>setReviewQuery(event.target.value)} placeholder="Search feedback…" className="min-w-[220px] flex-1"/><select value={reviewFilter} onChange={event=>setReviewFilter(event.target.value)} className="min-h-11 rounded-lg border border-[var(--rz-border)] bg-[var(--rz-surface)] px-3 text-sm"><option value="all">All statuses</option>{["new","replied","flagged","archived"].map(status=><option key={status}>{status}</option>)}</select></div>{filteredReviews.map(review=><Card key={review.id} className="p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-semibold">{"★".repeat(review.rating)}{"☆".repeat(5-review.rating)} · {review.title}</p><p className="mt-1 text-[10px] text-[var(--rz-muted)]">Sentiment: {review.rating>=4?"positive":review.rating===3?"neutral":"negative"} · derived from rating only</p><p className="mt-1 text-xs text-[var(--rz-muted)]">{review.customer} · {products.find(p=>p.id===review.productId)?.name??review.productId} · {new Date(review.createdAt).toLocaleDateString()}</p></div><div className="flex gap-2"><Badge>{review.status}</Badge></div></div><p className="mt-3 text-sm leading-6">{review.body}</p><div className="mt-4 flex flex-wrap gap-2">{["Thank you for sharing your experience. We appreciate the detailed feedback.","Thanks for raising this. Could you share a little more detail so we can investigate?","We’re sorry this did not meet expectations. We’ll review the issue and follow up."] .map((template,index)=><button key={index} onClick={()=>setReviews(current=>current.map(item=>item.id===review.id?{...item,replyDraft:template}:item))} className="min-h-8 rounded-lg border border-[var(--rz-border)] px-2 text-[10px]">{["Thank you","Ask for details","Acknowledge issue"][index]}</button>)}</div><label className="mt-4 block text-xs text-[var(--rz-muted)]">Reply draft<textarea value={review.replyDraft} onChange={event=>setReviews(current=>current.map(item=>item.id===review.id?{...item,replyDraft:event.target.value}:item))} className="mt-2 min-h-20 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3 text-sm" placeholder="Write a response for review…"/></label><div className="mt-3 flex flex-wrap gap-2"><Button disabled={!review.replyDraft.trim()} onClick={()=>saveReply(review)}>Save reply draft</Button><button onClick={()=>setReviews(current=>current.map(item=>item.id===review.id?{...item,status:"archived"}:item))} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Archive</button><button onClick={()=>setReviews(current=>current.map(item=>item.id===review.id?{...item,status:"flagged"}:item))} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Flag</button></div></Card>)}{!filteredReviews.length&&<EmptyState title="No matching feedback" description="Change the search or status filter."/>}</section>

  return <section className="space-y-5"><div><h2 className="text-xl font-semibold">Promotions</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">Create local promotion drafts and inspect margin impact. These drafts do not change storefront prices or checkout totals; server-side promotion support is not connected.</p></div><Card className="p-5"><div className="grid gap-4 md:grid-cols-2"><label className="text-sm">Promotion name<Input value={promotionName} onChange={event=>setPromotionName(event.target.value)} className="mt-2" placeholder="Holiday accessories offer"/></label><label className="text-sm">Requested discount (%) · draft only<Input type="number" min="1" max="90" value={promotionDiscount} onChange={event=>setPromotionDiscount(event.target.value)} className="mt-2"/></label><label className="text-sm">Starts<Input type="date" value={promotionStart} onChange={event=>setPromotionStart(event.target.value)} className="mt-2"/></label><label className="text-sm">Ends<Input type="date" value={promotionEnd} onChange={event=>setPromotionEnd(event.target.value)} className="mt-2"/></label></div><label className="mt-4 block text-sm">Products<select multiple value={promotionProducts} onChange={event=>setPromotionProducts(Array.from(event.target.selectedOptions).map(option=>option.value))} className="mt-2 min-h-36 w-full rounded-lg border border-[var(--rz-border)] bg-[var(--rz-bg)] p-3 text-sm">{products.map(product=><option key={product.id} value={product.id}>{product.name} · {money(product.priceCents)}</option>)}</select><span className="mt-1 block text-xs text-[var(--rz-muted)]">Use Ctrl/Cmd to select multiple products.</span></label>{marginPreview.length>0&&<div className="mt-4 space-y-2 rounded-xl bg-[var(--rz-bg)] p-3"><p className="text-[10px] text-[var(--rz-muted)]">Requested discount is not applied to customer prices or checkout. Server policy must validate the final chargeable price.</p>{marginPreview.map(item=><div key={item.product.id} className="flex flex-wrap justify-between gap-2 text-xs"><span>{item.product.name}</span><span>Estimated margin after request: {item.margin===null?"Not available":`${item.margin.toFixed(1)}%`}</span></div>)}</div>}<div className="mt-4 flex flex-wrap items-center gap-3"><Button disabled={!promotionValid} onClick={createPromotion}>Save local draft</Button>{promotionNotice&&<p role="status" className="text-xs text-[var(--rz-muted)]">{promotionNotice}</p>}</div></Card><div className="space-y-3">{promotions.map(promotion=><Card key={promotion.id} className="p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><strong>{promotion.name}</strong><p className="mt-1 text-xs text-[var(--rz-muted)]">{promotion.productIds.length} products · {promotion.discountPct}% preview · {new Date(promotion.startsAt).toLocaleDateString()} – {new Date(promotion.endsAt).toLocaleDateString()}</p></div><Badge>{promotion.status}</Badge></div><div className="mt-3 flex flex-wrap gap-2"><button onClick={()=>setPromotions(current=>current.map(item=>item.id===promotion.id?{...item,status:item.status==="paused"?"draft":"paused"}:item))} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">{promotion.status==="paused"?"Resume draft":"Pause draft"}</button><button onClick={()=>setPromotions(current=>current.filter(item=>item.id!==promotion.id))} className="min-h-9 rounded-lg px-3 text-xs text-[var(--rz-danger)]">Delete</button><button onClick={()=>void onSubmitRequest(`Review promotion proposal: ${promotion.name}; product IDs ${promotion.productIds.join(", ")}; requested discount ${promotion.discountPct}%. This is a draft only; server policy must validate margin and schedule before any price changes.`)} className="min-h-9 rounded-lg border border-[var(--rz-orange)] px-3 text-xs text-[var(--rz-orange)]">Prepare approval request</button></div></Card>)}{!promotions.length&&<EmptyState title="No promotion drafts" description="Create a draft above. Nothing is published or applied to checkout until server support exists."/>}</div></section>
}
