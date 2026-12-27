"use client"

import { SellerCharts, SellerInbox } from "./SellerInsights"
import { useEffect, useMemo, useState } from "react"
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import type { MerchantProduct } from "../../types"
import { money } from "../../data/api"
import { sampleOrders } from "../../data/simulate"
import { withOperatorToken } from "@/core/operator-auth-client"
import { Card, EmptyState } from "../shared/UI"

type Line={productId:string;qty:number}
type Order={id:string;status:string;createdAt:string;totalCents:number;items:Line[];isSynthetic:boolean;source?:string}
function parseOrderRows(value:unknown):Order[]{
  if(!Array.isArray(value))return[]
  return value.flatMap((raw):Order[]=>{
    if(!raw||typeof raw!=="object")return[]
    const row=raw as Record<string,unknown>
    if(typeof row.id!=="string"||typeof row.status!=="string"||typeof row.createdAt!=="string"||!Number.isInteger(row.totalCents))return[]
    const items=Array.isArray(row.items)?row.items.flatMap((rawLine):Line[]=>{if(!rawLine||typeof rawLine!=="object")return[];const line=rawLine as Record<string,unknown>;return typeof line.productId==="string"&&Number.isInteger(line.qty)?[{productId:line.productId,qty:Number(line.qty)}]:[]}):[]
    return[{id:row.id,status:row.status,createdAt:row.createdAt,totalCents:Number(row.totalCents),items,isSynthetic:row.isSynthetic===true,source:typeof row.source==="string"?row.source:undefined}]
  })
}
export default function SellerDashboard({operatorToken,products,onOpenOrders}:{operatorToken:string;products:MerchantProduct[];onOpenOrders:()=>void}){
  const [period,setPeriod]=useState(30)
  const [sample,setSample]=useState(true)
  const [reload,setReload]=useState(0)
  const requestKey=`${operatorToken}|${reload}`
  const [result,setResult]=useState<{key:string;orders:Order[];error:string;now:number}>(()=>({key:"",orders:[],error:"",now:Date.now()}))
  const loading=result.key!==requestKey,orders=result.orders,error=loading?"":result.error
  useEffect(()=>{
    const controller=new AbortController();let active=true
    fetch("/api/operator/orders?limit=200",{headers:withOperatorToken({Accept:"application/json"},operatorToken),cache:"no-store",signal:controller.signal})
      .then(async response=>{const body:unknown=await response.json().catch(()=>null);if(!response.ok)throw new Error(typeof body==="object"&&body!==null&&"error" in body&&typeof body.error==="string"?body.error:`Orders unavailable (${response.status})`);return body})
      .then(body=>{if(!active)return;const rows=typeof body==="object"&&body!==null&&"orders" in body?parseOrderRows((body as {orders:unknown}).orders):[];setResult({key:requestKey,orders:rows,error:"",now:Date.now()})})
      .catch(cause=>{if(active&&!controller.signal.aborted)setResult(previous=>({key:requestKey,orders:previous.orders,error:cause instanceof Error?cause.message:"Could not load orders",now:Date.now()}))})
    return()=>{active=false}
  },[operatorToken,requestKey])
  const now=result.now;const dayMs=86400000
  const recorded=orders.filter(order=>!order.isSynthetic&&order.source!=="demo-customer-checkout"&&Number.isFinite(Date.parse(order.createdAt)))
  const simulated=useMemo(()=>sampleOrders(products,now),[products,now])
  const liveOrders:Order[]=sample?simulated:recorded
  const current=liveOrders.filter(order=>now-Date.parse(order.createdAt)<period*dayMs&&Date.parse(order.createdAt)<=now)
  const previous=liveOrders.filter(order=>now-Date.parse(order.createdAt)>=period*dayMs&&now-Date.parse(order.createdAt)<period*2*dayMs)
  const sum=(rows:Order[])=>rows.reduce((total,order)=>total+order.totalCents,0)
  const currentRevenue=sum(current),previousRevenue=sum(previous)
  const pct=(a:number,b:number)=>b===0?null:((a-b)/b)*100
  const revenueDelta=pct(currentRevenue,previousRevenue),orderDelta=pct(current.length,previous.length)
  const currentAverage=current.length?Math.round(currentRevenue/current.length):0
  const previousAverage=previous.length?Math.round(previousRevenue/previous.length):0
  const averageDelta=pct(currentAverage,previousAverage)
  const trend=(()=>{
    const step=period===1?dayMs/24:period<=90?dayMs:dayMs*7
    const count=Math.ceil(period*dayMs/step)
    const rows=Array.from({length:count},(_,index)=>{const date=new Date(now-(count-1-index)*step);return{date:period===1?date.toLocaleTimeString(undefined,{hour:"numeric"}):date.toLocaleDateString(undefined,{month:"short",day:"numeric"}),revenueCents:0,orders:0}})
    for(const order of current){const item=rows[count-1-Math.floor((now-Date.parse(order.createdAt))/step)];if(item){item.revenueCents+=order.totalCents;item.orders++}}
    return rows
  })()
  const productTotals=new Map<string,number>()
  const categoryTotals=new Map<string,number>()
  for(const order of current)for(const line of order.items){productTotals.set(line.productId,(productTotals.get(line.productId)??0)+line.qty);const category=products.find(product=>product.id===line.productId)?.category??"Unmapped";categoryTotals.set(category,(categoryTotals.get(category)??0)+line.qty)}
  const topProducts=[...productTotals].map(([id,units])=>({name:products.find(product=>product.id===id)?.name??id,units})).sort((a,b)=>b.units-a.units).slice(0,6)
  const categoryMix=[...categoryTotals].map(([category,units])=>({category,units})).sort((a,b)=>b.units-a.units)
  const recent=[...liveOrders].sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)).slice(0,6)
  const pctText=(value:number|null)=>value===null?"No prior-period baseline":`${value>0?"+":""}${value.toFixed(1)}% vs previous ${period} days`
  const panel="rounded-2xl border border-[var(--rz-border)] bg-[var(--rz-surface)] p-4 md:p-5"
  return <section className="mb-6 space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">Performance dashboard</h2><p className="mt-1 text-xs text-[var(--rz-muted)]">{sample?"Simulated sample orders for demonstration. Switch to see recorded orders only.":"Verified order records only; preview checkout is excluded."}</p></div><div className="flex items-center gap-2"><div role="group" aria-label="Period" className="flex flex-wrap gap-1">{([[1,"1D"],[7,"1W"],[30,"1M"],[90,"3M"],[180,"6M"],[365,"1Y"]] as const).map(([days,label])=><button key={label} type="button" aria-pressed={period===days} onClick={()=>setPeriod(days)} className={`min-h-9 rounded-lg border px-3 text-xs ${period===days?"border-[var(--rz-orange)] bg-[var(--rz-orange-soft)] font-semibold":"border-[var(--rz-border)]"}`}>{label}</button>)}</div><button type="button" aria-pressed={sample} onClick={()=>setSample(value=>!value)} className="min-h-9 rounded-lg border border-[var(--rz-border)] px-3 text-xs">{sample?"Showing sample data":"Showing recorded orders"}</button><button onClick={()=>setReload(value=>value+1)} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs">Refresh</button></div></div>
    {loading?<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[1,2,3,4].map(item=><div key={item} className="h-28 animate-pulse rounded-2xl bg-[var(--rz-border)]/50"/>)}</div>:error?<EmptyState title="Dashboard data unavailable" description={error}/> : <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["Revenue",current.length?money(currentRevenue):"—",current.length?pctText(revenueDelta):"No verified orders in this period"],["Orders",current.length?String(current.length):"—",current.length?pctText(orderDelta):"No verified orders in this period"],["Average order",current.length?money(currentAverage):"—",current.length?pctText(averageDelta):"No verified orders in this period"],["Units sold",String(current.reduce((t,o)=>t+o.items.reduce((n,l)=>n+l.qty,0),0)),sample?"Sample data":"Recorded orders"]].map(([label,value,note])=><Card key={label} className="p-4"><p className="text-xs text-[var(--rz-muted)]">{label}</p><p className="my-3 font-display text-3xl font-semibold tabular-nums">{value}</p><p className="text-[10px] text-[var(--rz-muted)]">{note}</p></Card>)}</div>
      {current.length===0?<EmptyState title="No verified orders in this period" description="Dashboard revenue and product rankings appear after verified orders are recorded. Historical examples and preview checkouts are intentionally excluded."/>:<div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]"><Card className={panel}><h3 className="font-semibold">Revenue & order volume</h3><div className="mt-3 h-72"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={trend}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="date" tick={{fontSize:10}}/><YAxis yAxisId="revenue" tick={{fontSize:10}} tickFormatter={value=>money(Number(value))}/><YAxis yAxisId="orders" orientation="right" allowDecimals={false} tick={{fontSize:10}}/><Tooltip/><Legend/><Area yAxisId="revenue" dataKey="revenueCents" name="Revenue" fill="var(--rz-chart-1)" fillOpacity={0.14} stroke="var(--rz-chart-1)"/><Bar yAxisId="orders" dataKey="orders" name="Orders" fill="var(--rz-chart-2)"/></ComposedChart></ResponsiveContainer></div></Card><Card className={panel}><h3 className="font-semibold">Category mix</h3><div className="mt-3" style={{height:Math.max(288,categoryMix.length*30)}}><ResponsiveContainer width="100%" height="100%"><BarChart data={categoryMix} layout="vertical" margin={{left:10,right:16}}><CartesianGrid strokeDasharray="3 3" horizontal={false}/><XAxis type="number" allowDecimals={false} tick={{fontSize:10}}/><YAxis type="category" dataKey="category" width={150} interval={0} tick={{fontSize:10}}/><Tooltip/><Bar dataKey="units" name="Units" fill="var(--rz-chart-1)" radius={[0,5,5,0]}/></BarChart></ResponsiveContainer></div></Card></div>}
      <div className="grid gap-4 xl:grid-cols-2"><Card className={panel}><h3 className="font-semibold">Top products by units</h3>{topProducts.length?<div className="mt-3 h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={topProducts} layout="vertical" margin={{left:10,right:16}}><CartesianGrid strokeDasharray="3 3" horizontal={false}/><XAxis type="number" allowDecimals={false}/><YAxis type="category" dataKey="name" width={130} tick={{fontSize:10}}/><Tooltip/><Bar dataKey="units" name="Units" fill="var(--rz-chart-1)" radius={[0,5,5,0]}/></BarChart></ResponsiveContainer></div>:<EmptyState>No product line data in this period.</EmptyState>}</Card><Card className={panel}><div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Recent orders</h3><button onClick={onOpenOrders} className="min-h-9 text-xs text-[var(--rz-orange)]">All orders →</button></div>{recent.length?<div className="mt-3 space-y-3">{recent.map(order=><div key={order.id} className="flex items-center justify-between gap-3 border-b border-[var(--rz-border)] pb-2 last:border-0"><div className="min-w-0"><p className="truncate text-xs font-medium">{order.id}</p><p className="mt-1 text-[10px] text-[var(--rz-muted)]">{new Date(order.createdAt).toLocaleString()} · {order.status.replaceAll("_"," ")}</p></div><strong className="text-sm">{money(order.totalCents)}</strong></div>)}</div>:<EmptyState>No order history available.</EmptyState>}</Card></div>
      <SellerCharts orders={current} products={products} />
    </>}
    <SellerInbox token={operatorToken} products={products} />
  </section>
}
