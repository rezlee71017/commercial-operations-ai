import { describe, expect, it } from "vitest"
import { summarizeEvents } from "./events-analytics"
import type { UIEvent } from "./events"

const event = (id:string,type:UIEvent["type"],sessionId:string,at:string,query?:string):UIEvent=>({id,type,sessionId,at,query,isSynthetic:false})

describe("local event analytics",()=>{
  it("calculates unique-session funnel and unmet demand",()=>{
    const rows=[event("1","view","s1","2026-12-14T10:00:00.000Z"),event("2","add_to_cart","s1","2026-12-14T10:01:00.000Z"),event("3","no_result","s1","2026-12-14T10:02:00.000Z","usb-c monitor cable"),event("4","view","s2","2026-12-14T11:00:00.000Z"),event("5","checkout","s2","2026-12-14T11:01:00.000Z")]
    const result=summarizeEvents(rows)
    expect(result.sessionCount).toBe(2)
    expect(result.funnel.map(item=>item.sessions)).toEqual([2,1,1])
    expect(result.noResultQueries).toEqual([{query:"usb-c monitor cable",count:1}])
  })
  it("ignores synthetic and invalid records",()=>{
    const rows=[event("1","view","s1","2026-12-14T10:00:00.000Z"),{...event("2","checkout","s2","bad"),isSynthetic:true} as unknown as UIEvent]
    expect(summarizeEvents(rows).eventCount).toBe(1)
  })
})
