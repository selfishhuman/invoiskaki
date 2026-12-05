import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { MonthlyBatchInput } from "@/lib/batch"
import { fixtures } from "@/lib/fixtures"
import { buildUBL, wrapUBL } from "@/lib/mock/ubl"
import { examine } from "@/lib/mock/verify"
import { DraftRecord } from "@/lib/schemas"
import { withStore } from "@/lib/store"

let dir: string
const now = new Date("2026-12-05T04:00:00Z")
const later = new Date(+now + 4000)
const day = "2026-12-05"
const yesterday = "2026-12-04"
const meal = { name: "Lunch set", quantity: 2, unitPrice: 1250 }

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ik-batch-"))
  vi.stubEnv("INVOISKAKI_DATA_DIR", dir)
})
afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})

it("requires every saved day and closes the month after one batch, leaving invoice drafts separate", async () => {
  const samples = await fixtures()
  withStore((store) => {
    const individual = store.create({ draft: samples[0].draft, derivedFields: [] }, now)
    const consolidationDraft = store.create({ draft: samples[4].draft, derivedFields: [] }, now)
    expect(store.queue(now).days).toEqual([])
    const first = store.saveDailySale({ date: day, revision: 0, items: [meal] }, now)
    expect(first.total).toBe(2500)
    const edited = store.saveDailySale({ date: day, revision: first.revision, items: [{ ...meal, quantity: 2.5 }] }, now)
    expect(edited.total).toBe(3125)
    const earlier = store.saveDailySale({ date: yesterday, revision: 0, items: [{ ...meal, quantity: 1 }] }, now)
    const input = { days: [{ date: edited.date, revision: edited.revision }, { date: earlier.date, revision: earlier.revision }] }
    expect(() => store.submitBatch({ days: [input.days[0]] }, now)).toThrow("The monthly sales changed")
    expect(store.list(now).some((row) => row.isBatch)).toBe(false)
    const batch = store.submitBatch(input, now)
    expect(batch.status).toBe("submitted")
    expect(batch.draft.lines).toHaveLength(2)
    expect(batch.draft.totals.total).toBe(4375)
    expect(batch.batch).toEqual({ month: "2026-12", days: [
      { date: day, revision: edited.revision, total: 3125 },
      { date: yesterday, revision: earlier.revision, total: 1250 },
    ] })
    const doc = wrapUBL(buildUBL(batch.snapshot!), batch.invoiceNo)
    expect(examine(doc, now)).toEqual({ result: "PARTY_IDENTITY" })
    expect(examine(doc, now, true)).toEqual({ result: null })
    expect(store.queue(now).days.every((sale) => sale.batchId === batch.id)).toBe(true)
    expect(() => store.submitBatch(input, now)).toThrow("already has a consolidated invoice")
    expect(() => store.saveDailySale({ date: "2026-12-03", revision: 0, items: [meal] }, now)).toThrow("already has a consolidated invoice")
    expect(() => store.saveDailySale({ date: day, revision: edited.revision + 1, items: [meal] }, now)).toThrow()
    expect(store.get(individual.id, now).batchId).toBeUndefined()
    expect(store.get(consolidationDraft.id, now).batchId).toBeUndefined()
    expect(store.get(batch.id, later).status).toBe("valid")
    expect(store.list(later).filter((row) => row.isBatch)).toHaveLength(1)
    const nextMonth = new Date("2026-12-31T16:00:00Z")
    const january = store.saveDailySale({ date: "2027-01-01", revision: 0, items: [meal] }, nextMonth)
    expect(store.submitBatch({ days: [{ date: january.date, revision: january.revision }] }, nextMonth).status).toBe("submitted")
    expect(DraftRecord.safeParse({ ...batch, batch: { month: "2026-12", orders: [
      { id: individual.id, invoiceNo: individual.invoiceNo, day, revision: 1, total: 4375 },
    ] } }).success).toBe(true)
  })
})

it("uses the Kuala Lumpur month boundary and rejects future, stale, duplicate and invoice-based selections", () => {
  const lastMonth = new Date("2026-11-30T15:59:00Z")
  withStore((store) => {
    const past = store.saveDailySale({ date: "2026-11-30", revision: 0, items: [meal] }, lastMonth)
    const first = store.saveDailySale({ date: day, revision: 0, items: [meal] }, now)
    const selection = { date: first.date, revision: first.revision }
    const edited = store.saveDailySale({ date: day, revision: first.revision, items: [meal, meal] }, now)
    expect(store.queue(new Date("2026-11-30T16:00:00Z"))).toEqual({ today: "2026-12-01", days: [] })
    expect(store.queue(now).days.map((sale) => sale.date)).toEqual([day])
    expect(() => store.saveDailySale({ date: "2026-12-06", revision: 0, items: [meal] }, now)).toThrow()
    expect(() => store.saveDailySale({ date: day, revision: first.revision, items: [meal] }, now)).toThrow()
    expect(() => store.submitBatch({ days: [selection] }, now)).toThrow()
    expect(() => store.submitBatch({ days: [{ date: day, revision: edited.revision }, { date: past.date, revision: past.revision }] }, now)).toThrow()
    expect(MonthlyBatchInput.safeParse({ days: [selection, selection] }).success).toBe(false)
    expect(MonthlyBatchInput.safeParse({ month: "2026-12", orders: [{ id: "invoice", revision: 1 }] }).success).toBe(false)
    expect(store.queue(now).days[0].batchId).toBeUndefined()
    expect(store.list(now).some((row) => row.isBatch)).toBe(false)
  })
})

it("retains a rejected batch and releases its daily sales for a fresh submission", () => {
  withStore((store) => {
    const first = store.saveDailySale({ date: day, revision: 0, items: [meal] }, now)
    const tin = store.seller().tin
    store.patchSeller({ tin: "invalid" })
    const rejected = store.submitBatch({ days: [{ date: day, revision: first.revision }] }, now)
    expect(store.get(rejected.id, later).status).toBe("invalid")
    expect(store.get(rejected.id, later).snapshot?.mockReason).toBe("PARTY_IDENTITY")
    const released = store.queue(later).days[0]
    expect(released.batchId).toBeUndefined()
    expect(released.revision).toBe(first.revision + 2)
    store.patchSeller({ tin })
    const next = store.submitBatch({ days: [{ date: released.date, revision: released.revision }] }, later)
    expect(next.id).not.toBe(rejected.id)
    expect(store.get(next.id, new Date(+later + 4000)).status).toBe("valid")
  })
})
