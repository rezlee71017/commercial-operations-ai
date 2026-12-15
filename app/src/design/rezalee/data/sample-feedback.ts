export type SampleReview = {
  id: string
  productId: string
  customer: string
  rating: 1|2|3|4|5
  title: string
  body: string
  status: "new"|"replied"|"flagged"|"archived"
  replyDraft: string
  createdAt: string
  isSynthetic: true
}

export const seedReviews: SampleReview[] = [
  { id:"rv-001", productId:"a1", customer:"Jordan M.", rating:5, title:"Comfortable for long calls", body:"The ear cups stay comfortable during long work sessions. The multipoint connection is useful.", status:"new", replyDraft:"", createdAt:"2026-11-28T10:00:00.000Z", isSynthetic:true },
  { id:"rv-002", productId:"a2", customer:"Taylor R.", rating:4, title:"Good value", body:"Sound is clear and the wired option is useful. I knew it did not have ANC before buying.", status:"new", replyDraft:"", createdAt:"2026-11-26T14:00:00.000Z", isSynthetic:true },
  { id:"rv-003", productId:"w1", customer:"Casey L.", rating:3, title:"Works with my desk", body:"The display is fine for everyday work, but I needed to check the stand height first.", status:"flagged", replyDraft:"", createdAt:"2026-11-23T09:00:00.000Z", isSynthetic:true },
  { id:"rv-004", productId:"m1", customer:"Morgan K.", rating:5, title:"Easy to carry", body:"The phone feels compact and the battery lasts through my usual day.", status:"replied", replyDraft:"Thanks for sharing your experience.", createdAt:"2026-11-20T12:00:00.000Z", isSynthetic:true },
  { id:"rv-005", productId:"t1", customer:"Alex P.", rating:4, title:"Useful tablet", body:"Good for reading and note-taking. Keyboard compatibility was the deciding factor.", status:"new", replyDraft:"", createdAt:"2026-11-18T16:00:00.000Z", isSynthetic:true },
  { id:"rv-006", productId:"w1", customer:"Riley S.", rating:1, title:"Did not fit my desk", body:"The mounting clamp did not fit the thickness of my desk. I should have checked the measurements first.", status:"new", replyDraft:"", createdAt:"2026-11-15T11:00:00.000Z", isSynthetic:true },
]
