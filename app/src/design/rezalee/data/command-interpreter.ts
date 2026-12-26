import type { MerchantProduct } from "../types"

export type CommandOrder = { id:string; status:string; totalCents:number; createdAt:string; isSynthetic:boolean; source?:string }
export type CommandReview = { id:string; productId:string; customer:string; rating:number; title:string; body:string; isSynthetic:boolean }
export type CommandContext = { orders?:CommandOrder[]; reviews?:CommandReview[]; now?:number }
export type CommandPreview =
  | { kind: "restock"; title: string; summary: string; products: Array<{ product: MerchantProduct; before: number; after: number }>; requestText: string; requiresApproval: true }
  | { kind: "discount"; title: string; summary: string; products: Array<{ product: MerchantProduct; requestedDiscountPct: number; beforeMarginPct: number; afterMarginPct: number }>; requestText: string; requiresApproval: true }
  | { kind: "margin"; title: string; summary: string; products: Array<{ product: MerchantProduct; marginPct: number }>; requiresApproval: false }
  | { kind: "orders"; title: string; summary: string; orders: CommandOrder[]; requiresApproval: false }
  | { kind: "reviews"; title: string; summary: string; reviews: Array<CommandReview & { draftReply:string }>; requiresApproval: false }
  | { kind: "unsupported"; title: string; summary: string; requiresApproval: false }

export interface CommandInterpreter { parse(input:string,products:MerchantProduct[],context?:CommandContext):CommandPreview }
const marginPct=(product:MerchantProduct,priceCents=product.priceCents)=>priceCents>0?((priceCents-product.costCents)/priceCents)*100:0

export const deterministicCommandInterpreter:CommandInterpreter={
  parse(input,products,context={}){
    const text=input.trim()
    const restock=text.match(/^restock\s+(.+?)\s+under\s+(\d+)\s+by\s+(\d+)$/i)
    if(restock){
      const[,target,thresholdText,targetText]=restock;const threshold=Number(thresholdText),targetStock=Number(targetText)
      if(!Number.isInteger(threshold)||!Number.isInteger(targetStock)||threshold<0||targetStock<=threshold)return{kind:"unsupported",title:"Invalid restock target",summary:"The target quantity must be an integer greater than the low-stock threshold.",requiresApproval:false}
      const matches=products.filter(product=>(!product.isSynthetic||products.every(p=>p.isSynthetic))&&`${product.name} ${product.kind} ${product.category}`.toLowerCase().includes(target.toLowerCase())&&product.stock<threshold)
      return{kind:"restock",title:"Restock preview",summary:matches.length?`Set the on-hand quantity to ${targetStock} for ${matches.length} live product(s). This change requires seller approval.`:"No live inventory records match the requested type and stock threshold; sample stock is excluded.",products:matches.map(product=>({product,before:product.stock,after:targetStock})),requestText:`Restock ${target} products currently under ${threshold} units to ${targetStock} units. Affected live catalog rows: ${matches.map(product=>`${product.id} (${product.name}): ${product.stock} -> ${targetStock}`).join("; ")}. Revalidate stock and require human approval.`,requiresApproval:true}
    }
    const margin=text.match(/^(?:show\s+)?products\s+with\s+margin\s+below\s+(\d+(?:\.\d+)?)\s*%$/i)
    if(margin){const threshold=Number(margin[1]);const matches=products.filter(product=>(!product.isSynthetic||products.every(p=>p.isSynthetic))).map(product=>({product,marginPct:marginPct(product)})).filter(item=>item.marginPct<threshold).sort((a,b)=>a.marginPct-b.marginPct);return{kind:"margin",title:`Products below ${threshold}% margin`,summary:`${matches.length} live product(s) have a calculated margin below the requested threshold. Non-live catalog economics are excluded.`,products:matches,requiresApproval:false}}
    const discount=text.match(/^discount\s+(.+?)\s+(\d+(?:\.\d+)?)\s*%$/i)
    if(discount){const[,target,pctText]=discount;const pct=Number(pctText);if(pct<=0||pct>90)return{kind:"unsupported",title:"Discount outside supported range",summary:"Enter a requested discount greater than 0% and no more than 90%. The server still enforces the active discount and margin policy.",requiresApproval:false};const words=target.toLowerCase().split(/\s+/).filter(Boolean);const matches=products.filter(product=>(!product.isSynthetic||products.every(p=>p.isSynthetic))&&words.every(word=>`${product.brand} ${product.kind} ${product.name}`.toLowerCase().includes(word)));return{kind:"discount",title:"Discount scenario preview",summary:matches.length?`Preview ${pct}% off for ${matches.length} live product(s). New prices and margin impact are estimates only; server policy and human approval remain required.`:"No live catalog products match that brand or product type.",products:matches.map(product=>{const afterPriceCents=Math.round(product.priceCents*(1-pct/100));return{product,requestedDiscountPct:pct,beforeMarginPct:marginPct(product),afterMarginPct:marginPct(product,afterPriceCents)}}),requestText:`Prepare a ${pct}% discount proposal for ${target}. Affected live catalog rows: ${matches.map(product=>`${product.id} (${product.name}): ${product.priceCents} cents -> ${Math.round(product.priceCents*(1-pct/100))} cents`).join("; ")}. Include margin impact, validate against seller policy, and route for human approval.`,requiresApproval:true}}
    const orderQuery=text.match(/^orders?\s+(?:from\s+)?(last week|yesterday|today)\s+over\s+\$?(\d+(?:\.\d{1,2})?)$/i)
    if(orderQuery){
      if(!context.orders)return{kind:"unsupported",title:"Order data unavailable",summary:"The operator order list could not be loaded. No order rows or totals have been invented.",requiresApproval:false}
      const now=context.now??Date.now();const end=new Date(now);const start=new Date(now)
      if(orderQuery[1].toLowerCase()==="today")start.setHours(0,0,0,0)
      else if(orderQuery[1].toLowerCase()==="yesterday"){start.setDate(start.getDate()-1);start.setHours(0,0,0,0);end.setTime(start.getTime()+86400000-1)}
      else start.setTime(now-7*86400000)
      const minimum=Math.round(Number(orderQuery[2])*100)
      const matches=context.orders.filter(order=>!order.isSynthetic&&order.source!=="demo-customer-checkout"&&Date.parse(order.createdAt)>=start.getTime()&&Date.parse(order.createdAt)<=end.getTime()&&order.totalCents>minimum).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))
      return{kind:"orders",title:"Order query preview",summary:`${matches.length} verified order(s) from ${orderQuery[1].toLowerCase()} exceed ${new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(minimum/100)}. Preview only; no order status was changed.`,orders:matches,requiresApproval:false}
    }
    if(/draft\s+repl(?:y|ies)|1[- ]star\s+reviews?/i.test(text)){
      if(!context.reviews)return{kind:"unsupported",title:"Review data unavailable",summary:"Review records could not be loaded. No customer feedback has been invented.",requiresApproval:false}
      const matches=context.reviews.filter(review=>review.rating===1).map(review=>({...review,draftReply:"We’re sorry this experience did not meet expectations. If you can share a little more detail about what happened, we’ll review it carefully and follow up."}))
      return{kind:"reviews",title:"One-star reply drafts",summary:`Prepared ${matches.length} editable draft(s) from available one-star review records. Drafts are not sent to customers.`,reviews:matches,requiresApproval:false}
    }
    return{kind:"unsupported",title:"Command not recognized",summary:"Try: “restock mice under 5 by 20”, “show products with margin below 25%”, “discount Sonora headphones 10%”, “orders from last week over $200”, or “draft replies for 1-star reviews”.",requiresApproval:false}
  }
}
