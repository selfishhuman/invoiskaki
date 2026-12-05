import { z } from "zod"
import { assess } from "./rules"
import { CompleteOrder, type DraftRecord, type SellerProfile } from "./schemas"

export const BatchSelection = z.strictObject({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  orders: z.array(z.strictObject({id:z.uuid(),revision:z.int().positive()})).min(1).max(100)
}).refine(v => new Set(v.orders.map(r=>r.id)).size === v.orders.length, "Duplicate orders")
export const QueueEntry = z.strictObject({
  id:z.uuid(), invoiceNo:z.string(), revision:z.int().positive(), day:z.iso.date(), total:z.int().nonnegative()
})
export const Queue = z.strictObject({orders:z.array(QueueEntry)})
const localDay = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kuala_Lumpur",year:"numeric",month:"2-digit",day:"2-digit"})
export function eligible(r:DraftRecord,p:SellerProfile,now:Date) {
  if (r.status!=="draft" || r.snapshot || r.batchId || r.batch || r.retryOf!==undefined ||
      r.draft.restrictedActivity || Date.parse(r.draft.issueDate)>+now) return
  const checks=assess(r.draft,p,now,r.confirmed)
  // A monthly batch has its own issue time. The original sale date remains unchanged.
  if(checks.route!=="consolidation" || checks.issues.some(i=>i.code==="LOW_CONFIDENCE" ||
     (i.severity==="error" && i.code!=="ISSUANCE_WINDOW_EXCEEDED"))) return
  const parsed=CompleteOrder.safeParse(r.draft)
  if(!parsed.success || parsed.data.totals.tax!==0 || parsed.data.lines.some(l=>l.taxType!=="06")) return
  return QueueEntry.parse({id:r.id,invoiceNo:r.invoiceNo,revision:r.revision,day:localDay.format(new Date(r.draft.issueDate)),total:parsed.data.totals.total})
}
