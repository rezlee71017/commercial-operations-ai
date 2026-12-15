"use client"

import { useEffect, useMemo, useState } from "react"
import { getTrackedEvents } from "../../data/events"
import { summarizeEvents } from "../../data/events-analytics"
import { Card, EmptyState } from "../shared/UI"

const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]
export default function LocalDemandAnalytics() {
  const [events,setEvents]=useState(()=>typeof window==="undefined"?[]:getTrackedEvents())
  useEffect(()=>{
    const refresh=()=>setEvents(getTrackedEvents())
    refresh()
    window.addEventListener("rezalee:events-updated",refresh)
    window.addEventListener("storage",refresh)
    return ()=>{window.removeEventListener("rezalee:events-updated",refresh);window.removeEventListener("storage",refresh)}
  },[])
  const summary=useMemo(()=>summarizeEvents(events),[events])
  const maxHeat=Math.max(1,...summary.heatmap.flat())
  const exportEvents=()=>{
    const csv=["id,type,productId,query,sessionId,at",...events.map(event=>[event.id,event.type,event.productId??"",JSON.stringify(event.query??""),event.sessionId,event.at].join(","))].join("\r\n")
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}))
    const anchor=document.createElement("a");anchor.href=url;anchor.download="rezalee-local-events.csv";anchor.click();URL.revokeObjectURL(url)
  }
  return <section className="mt-6 space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-semibold">Local funnel & demand signals</h2><p className="mt-1 text-sm text-[var(--rz-muted)]">Computed from real interactions in this browser only. These are not cross-customer or server-wide analytics.</p></div><button onClick={exportEvents} disabled={!events.length} className="min-h-10 rounded-lg border border-[var(--rz-border)] px-3 text-xs disabled:opacity-40">Export event CSV</button></div>
    <div className="grid gap-3 sm:grid-cols-3"><Card className="p-4"><p className="text-xs text-[var(--rz-muted)]">Recorded interactions</p><p className="mt-2 text-2xl font-semibold tabular-nums">{summary.eventCount}</p></Card><Card className="p-4"><p className="text-xs text-[var(--rz-muted)]">Browser sessions</p><p className="mt-2 text-2xl font-semibold tabular-nums">{summary.sessionCount}</p></Card><Card className="p-4"><p className="text-xs text-[var(--rz-muted)]">No-result searches</p><p className="mt-2 text-2xl font-semibold tabular-nums">{events.filter(event=>event.type==="no_result").length}</p></Card></div>
    <div className="grid gap-4 xl:grid-cols-2"><Card className="p-5"><h3 className="font-semibold">Session funnel</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Unique browser sessions that performed each action at least once.</p>{summary.sessionCount? <div className="mt-4 space-y-4">{summary.funnel.map((item,index)=><div key={item.stage}><div className="flex justify-between gap-3 text-xs"><span className="capitalize">{item.stage.replaceAll("_"," ")}</span><strong>{item.sessions} sessions {item.conversionPct!==null?`· ${item.conversionPct}% of viewers`:""}</strong></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--rz-border)]"><div className="h-full rounded-full bg-[var(--rz-green)]" style={{width:`${summary.funnel[0].sessions?item.sessions/summary.funnel[0].sessions*100:0}%`}}/></div></div>)}</div>:<EmptyState title="No funnel events yet" description="Browse a product, add it to your bag and complete a preview checkout to populate this chart."/>}</Card>
      <Card className="p-5"><h3 className="font-semibold">Unmet search demand</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Search terms that returned no catalog matches, from this browser only.</p>{summary.noResultQueries.length?<div className="mt-4 space-y-3">{summary.noResultQueries.map(item=><div key={item.query} className="flex items-center justify-between gap-3 border-b border-[var(--rz-border)] pb-2 text-xs last:border-0"><span className="min-w-0 flex-1 break-words">{item.query}</span><strong className="tabular-nums">{item.count}</strong></div>)}</div>:<EmptyState title="No unmet searches recorded" description="A search with no matching products will appear here."/>}</Card></div>
    <Card className="p-5"><h3 className="font-semibold">Activity by weekday and hour</h3><p className="mt-1 text-xs text-[var(--rz-muted)]">Browser-local event timestamps, using the local time zone of the device.</p><div className="mt-4 overflow-x-auto"><div className="min-w-[760px]"><div className="grid grid-cols-[36px_repeat(24,minmax(0,1fr))] gap-1"><span/>{Array.from({length:24},(_,hour)=><span key={hour} className="text-center text-[9px] text-[var(--rz-muted)]">{hour%3===0?hour:""}</span>)}{summary.heatmap.map((row,day)=><div key={day} className="contents"><span className="self-center text-[10px] text-[var(--rz-muted)]">{DAYS[day]}</span>{row.map((count,hour)=><span key={hour} title={`${DAYS[day]} ${hour}:00 · ${count} events`} aria-label={`${DAYS[day]} ${hour}:00 · ${count} events`} className="aspect-square rounded-[3px]" style={{backgroundColor:"var(--rz-green)",opacity:count?0.12+(count/maxHeat)*0.88:0.06}}/>)}</div>)}</div><div className="mt-3 flex items-center justify-end gap-2 text-[10px] text-[var(--rz-muted)]"><span>Less</span>{[0.06,0.3,0.55,0.8,1].map(value=><span key={value} className="h-3 w-3 rounded-sm" style={{backgroundColor:"var(--rz-green)",opacity:value}}/>)}<span>More</span></div></div></div></Card>
  </section>
}
