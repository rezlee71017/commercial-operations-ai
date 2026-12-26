/** Plain files a shopper can take away or bring in. */
import type { MerchantProduct } from "../types"
import { findSlots, normalize } from "./taxonomy"
import { findProducts } from "./understand"

const cell = (value: string | number) => { const text = String(value); return `"${(/^[=+\-@]/.test(text) ? "'" : "") + text.replace(/"/g, '""')}"` }
export const toCsv = (rows: Array<Array<string | number>>) => rows.map(row => row.map(cell).join(",")).join("\n")

export function downloadFile(name: string, content: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement("a")
  link.href = url; link.download = name; link.click()
  URL.revokeObjectURL(url)
}

/** Reads a shopping list: one item per line, optional quantity ("2, mouse" or "2x mouse"). */
export function readList(text: string, products: MerchantProduct[]) {
  const wanted = new Map<string, number>()
  const unknown: string[] = []
  for (const line of text.split(/\r?\n/).map(l => l.replace(/"/g, "").trim()).filter(Boolean).slice(0, 40)) {
    if (/^(item|product|name|qty|quantity)\b/i.test(line)) continue
    const qty = Math.min(20, Number(line.match(/^(\d{1,2})\s*[x×,;]?\s+|[,;]\s*(\d{1,2})$/i)?.slice(1).find(Boolean) ?? 1) || 1)
    const query = line.replace(/^(\d{1,2})\s*[x×,;]?\s+/i, "").split(/[,;]/)[0].trim()
    const named = findProducts(query, products)
    const slot = findSlots(normalize(query))[0]?.slot ?? (named[0] ? findSlots(normalize(named[0].kind))[0]?.slot : undefined)
    if (slot) wanted.set(slot, Math.min(20, (wanted.get(slot) ?? 0) + qty))
    else unknown.push(line)
  }
  return { wanted: [...wanted].map(([slot, qty]) => ({ slot, qty })), unknown }
}
