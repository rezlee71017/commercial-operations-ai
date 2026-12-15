export type CatalogCsvRow = { id: string; priceCents: number; stock: number }
export type CatalogCsvResult = { ok: true; rows: CatalogCsvRow[] } | { ok: false; errors: string[] }

function parseCsvLine(line: string): string[] {
  const cells: string[] = []
  let value = ""
  let quoted = false
  for (let index = 0; index < line.length; index++) {
    const char = line[index]
    if (char === '"') {
      if (quoted && line[index + 1] === '"') { value += '"'; index++ }
      else quoted = !quoted
    } else if (char === "," && !quoted) { cells.push(value.trim()); value = "" }
    else value += char
  }
  if (quoted) throw new Error("Unclosed quoted CSV field.")
  cells.push(value.trim())
  return cells
}

export function parseCatalogCsv(text: string, knownIds: ReadonlySet<string>): CatalogCsvResult {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  if (lines.length < 2) return { ok:false, errors:["CSV must include a header and at least one product row."] }
  let header: string[]
  try { header = parseCsvLine(lines[0]).map(value=>value.toLowerCase()) }
  catch { return { ok:false, errors:["CSV header contains invalid quoting."] } }
  if (header.join(",") !== "id,pricecents,stock") return { ok:false, errors:["Required columns are exactly: id,priceCents,stock."] }
  const errors: string[] = []
  const rows: CatalogCsvRow[] = []
  const seen = new Set<string>()
  lines.slice(1).forEach((line,index)=>{
    let cells: string[]
    try { cells=parseCsvLine(line) } catch { errors.push(`Row ${index+2}: invalid quoted field.`); return }
    if(cells.length!==3){errors.push(`Row ${index+2}: expected 3 columns.`);return}
    const [id,priceRaw,stockRaw]=cells
    const priceCents=Number(priceRaw),stock=Number(stockRaw)
    if(!id||!knownIds.has(id)){errors.push(`Row ${index+2}: unknown product ID "${id}".`);return}
    if(seen.has(id)){errors.push(`Row ${index+2}: duplicate product ID "${id}".`);return}
    if(!Number.isSafeInteger(priceCents)||priceCents<500||priceCents>250000){errors.push(`Row ${index+2}: priceCents must be an integer from 500 to 250000.`);return}
    if(!Number.isInteger(stock)||stock<0||stock>999){errors.push(`Row ${index+2}: stock must be a whole number from 0 to 999.`);return}
    seen.add(id);rows.push({id,priceCents,stock})
  })
  return errors.length?{ok:false,errors}:{ok:true,rows}
}

export function catalogCsv(rows: Array<{id:string;name:string;brand:string;category:string;priceCents:number;costCents:number;stock:number}>): string {
  const quote=(value:string)=>`"${value.replace(/"/g,'""')}"`
  return ["id,name,brand,category,priceCents,costCents,stock",...rows.map(row=>[row.id,quote(row.name),quote(row.brand),quote(row.category),row.priceCents,row.costCents,row.stock].join(","))].join("\r\n")
}
