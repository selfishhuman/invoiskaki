import { type Summary } from "./schemas"
import { toSen } from "./money"
export type Filter = "all" | "action" | "draft" | "valid" | "consolidated"
export function searchLedger(rows: Summary[], query: string, filter: Filter) {
  const q = query.trim().toLowerCase()
  const m = /^(?:rm\s*)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)$/i.exec(q)
  let sen: number | undefined
  if (m) {
    try {
      sen = toSen(m[1].replaceAll(",", ""))
    } catch {
      /* Out-of-range amounts cannot match. */
    }
  }
  return rows.filter(
    (r) =>
      (filter === "all" ||
        (filter === "consolidated" ? r.isBatch : filter === "action" ? r.needsAction : r.status === filter && !r.batchId)) &&
      (!q ||
        r.buyerName?.toLowerCase().includes(q) ||
        r.invoiceNo.toLowerCase().includes(q) ||
        (sen !== undefined && r.total === sen)),
  )
}
const day = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kuala_Lumpur",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})
export function counts(rows: Summary[], now = new Date()) {
  const today = day.format(now)
  return {
    today: rows.filter((r) => day.format(new Date(r.createdAt)) === today)
      .length,
    action: rows.filter((r) => r.needsAction).length,
  }
}
