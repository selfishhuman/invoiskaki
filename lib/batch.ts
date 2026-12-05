import { z } from "zod"
import { lineSen } from "./money"

export const DailyItem = z.strictObject({
  name: z.string().trim().min(1).max(500),
  quantity: z.number().positive(),
  unitPrice: z.int().nonnegative(),
})
const items = z.array(DailyItem).min(1).max(1000)
const date = z.iso.date()
const revision = z.int().positive()
export const SaveDailySale = z.strictObject({
  date,
  revision: z.int().nonnegative(),
  items,
})
export const DailySale = z.strictObject({
  date,
  revision,
  items,
  total: z.int().nonnegative(),
  batchId: z.uuid().optional(),
})
export const Queue = z.strictObject({
  today: date,
  days: z.array(DailySale).max(31),
})
const reviewedDay = z.strictObject({ date, revision })
export const MonthlyBatchInput = z.strictObject({
  days: z.array(reviewedDay).min(1).max(31),
}).refine(({ days }) => new Set(days.map((day) => day.date)).size === days.length, "Duplicate sales dates")

export type DailySale = z.infer<typeof DailySale>
export type DailyItem = z.infer<typeof DailyItem>

const localDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kuala_Lumpur",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})
export function salesDate(now: Date) {
  return localDate.format(now)
}

export function dailyTotal(items: DailyItem[]) {
  const total = items.reduce((sum, item) => sum + lineSen(item.quantity, item.unitPrice), 0)
  if (!Number.isSafeInteger(total)) throw new RangeError("Sales total exceeds safe integer range")
  return total
}
