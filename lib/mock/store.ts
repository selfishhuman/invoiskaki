import { MonthlyBatchInput, DailySale, dailyTotal, Queue, salesDate, SaveDailySale } from "../batch"
import { enrich } from "../enrich"
import { randomUUID, randomBytes } from "node:crypto"
import type { DatabaseSync } from "node:sqlite"
import { z } from "zod"
import { AppError } from "../errors"
import { assess } from "../rules"
import {
  CompleteOrder,
  Attempts,
  SellerProfile as Profile,
  RetrySupplierInput,
  DraftRecord,
  SubmissionSnapshot,
  SubmissionStatus,
  type SellerProfile,
} from "../schemas"
import { buildUBL, wrapUBL, sha } from "./ubl"
import { Envelope, examine, MAX_BODY } from "./verify"

export const mockTables = `CREATE TABLE IF NOT EXISTS daily_sales (day TEXT PRIMARY KEY, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS mock_batches(uid TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, received INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS mock_fingerprints ON mock_batches(fingerprint,received);
CREATE TABLE IF NOT EXISTS mock_documents(uuid TEXT PRIMARY KEY,batch TEXT NOT NULL,code TEXT NOT NULL,document TEXT NOT NULL,readyAt INTEGER NOT NULL,reason TEXT);
CREATE TABLE IF NOT EXISTS mock_rejections(batch TEXT NOT NULL,code TEXT NOT NULL,reason TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rejected_revisions(draftId TEXT NOT NULL,revision INTEGER NOT NULL,body TEXT NOT NULL,PRIMARY KEY(draftId,revision));`
export function mockOnly() {
  if ((process.env.SUBMISSION_MODE ?? "mock") !== "mock")
    throw new AppError(
      503,
      "MOCK_ONLY",
      "Only the local simulator is available.",
    )
}
const uid = () => randomBytes(13).toString("hex")
const mockId = z.string().regex(/^[0-9a-zA-Z]{26}$/)
const accepted = z.object({ uuid: mockId, invoiceCodeNumber: z.string() })
const rejected = z.object({
  invoiceCodeNumber: z.string(),
  error: z.object({ code: z.string(), message: z.string() }),
})
const Receipt = z.object({
  submissionUID: mockId,
  acceptedDocuments: z.array(accepted),
  rejectedDocuments: z.array(rejected),
})
export const Details = z.object({
  uuid: mockId,
  submissionUID: mockId,
  internalId: z.string(),
  status: z.enum(["Submitted", "Valid", "Invalid"]),
  dateTimeValidated: z.iso.datetime().optional(),
  reason: z.string().optional(),
})
type Tx = <T>(fn: () => T) => T
export function invoiceSeller(r: DraftRecord, profile: SellerProfile) {
  return r.snapshot?.seller ?? Profile.parse({ ...profile, ...r.retrySupplier })
}
export function mockOperations(
  db: DatabaseSync,
  tx: Tx,
  read: (id: string) => DraftRecord,
  seller: () => SellerProfile,
) {
  function receive(input: z.infer<typeof Envelope>, now: Date, consolidated = false) {
    mockOnly()
    const parsed = Envelope.safeParse(input)
    if (!parsed.success)
      throw new AppError(400, "INVALID_ENVELOPE", "Expected 1–100 documents.")
    const payload = JSON.stringify(parsed.data)
    if (Buffer.byteLength(payload) > MAX_BODY)
      throw new AppError(
        413,
        "SUBMISSION_TOO_LARGE",
        "Submission exceeds 5 MB.",
      )
    const fingerprint = sha(payload)
    const prior = db
      .prepare(
        "SELECT received FROM mock_batches WHERE fingerprint=? AND received>? ORDER BY received DESC LIMIT 1",
      )
      .get(fingerprint, +now - 600000)
    if (prior)
      throw new AppError(
        422,
        "DUPLICATE_SUBMISSION",
        "This payload was already received.",
        Math.max(1, Math.ceil((Number(prior.received) + 600000 - +now) / 1000)),
      )
    const batch = uid(),
      ok: z.infer<typeof accepted>[] = [],
      bad: z.infer<typeof rejected>[] = []
    db.prepare("INSERT INTO mock_batches VALUES(?,?,?)").run(
      batch,
      fingerprint,
      +now,
    )
    for (const entry of parsed.data.documents) {
      const check = examine(entry, now, consolidated)
      if ("rejected" in check) {
        bad.push({
          invoiceCodeNumber: entry.codeNumber,
          error: {
            code: check.rejected,
            message: "The local simulator rejected this document.",
          },
        })
        db.prepare("INSERT INTO mock_rejections VALUES(?,?,?)").run(
          batch,
          entry.codeNumber,
          check.rejected,
        )
      } else {
        const uuid = uid()
        db.prepare("INSERT INTO mock_documents VALUES(?,?,?,?,?,?)").run(
          uuid,
          batch,
          entry.codeNumber,
          entry.document,
          +now + 3000,
          check.result,
        )
        ok.push({ uuid, invoiceCodeNumber: entry.codeNumber })
      }
    }
    return Receipt.parse({
      submissionUID: batch,
      acceptedDocuments: ok,
      rejectedDocuments: bad,
    })
  }
  function details(uuid: string, now: Date) {
    const r =
      mockId.safeParse(uuid).success &&
      db
        .prepare(
          "SELECT batch,code,readyAt,reason FROM mock_documents WHERE uuid=?",
        )
        .get(uuid)
    if (!r)
      throw new AppError(404, "MOCK_NOT_FOUND", "Unknown simulator reference.")
    const done = +now >= Number(r.readyAt)
    return Details.parse({
      uuid,
      submissionUID: r.batch,
      internalId: r.code,
      status: !done ? "Submitted" : r.reason ? "Invalid" : "Valid",
      ...(done
        ? {
            dateTimeValidated: new Date(Number(r.readyAt)).toISOString(),
            reason: r.reason ?? undefined,
          }
        : {}),
    })
  }
  function write(r: DraftRecord) {
    db.prepare("UPDATE drafts SET body=? WHERE id=?").run(
      JSON.stringify(DraftRecord.parse(r)),
      r.id,
    )
  }
  function refresh(id: string, now: Date) {
    const r = read(id),
      snap = r.snapshot
    if (r.status !== "submitted" || !snap?.uuid) return r
    const d = details(snap.uuid, now)
    if (d.status !== "Submitted") {
      r.status = d.status === "Valid" ? "valid" : "invalid"
      r.updatedAt = d.dateTimeValidated!
      r.revision++
      snap.validatedAt = d.dateTimeValidated
      if (r.batch && r.status === "invalid") release(r, now)
      snap.mockReason = d.reason
      write(r)
    }
    return r
  }
  function release(r: DraftRecord, now: Date) {
    if (!r.batch) return
    if ("days" in r.batch) {
      for (const member of r.batch.days) {
        const sale = dailySale(member.date)
        if (sale?.batchId === r.id)
          saveSale({ ...sale, batchId: undefined, revision: sale.revision + 1 })
      }
      return
    }
    for (const member of r.batch.orders) {
      const source = read(member.id)
      if (source.batchId === r.id)
        write({ ...source, batchId: undefined, revision: source.revision + 1, updatedAt: now.toISOString() })
    }
  }
  function settleBatches(now:Date) {
    for(const row of db.prepare("SELECT id FROM drafts WHERE json_extract(body,'$.batch') IS NOT NULL AND json_extract(body,'$.status')='submitted'").all()) refresh(String(row.id),now)
  }
  function status(r: DraftRecord) {
    return SubmissionStatus.parse({
      status: r.status,
      uuid: r.snapshot?.uuid,
      submissionUID: r.snapshot?.submissionUID,
      validatedAt: r.snapshot?.validatedAt,
      reason: r.snapshot?.mockReason,
    })
  }
  function archived(id: string, revision: number) {
    const row = db
      .prepare(
        "SELECT body FROM rejected_revisions WHERE draftId=? AND revision=?",
      )
      .get(id, revision)
    if (!row)
      throw new AppError(404, "NO_ATTEMPT", "Rejected revision not found.")
    return DraftRecord.parse(JSON.parse(String(row.body)))
  }
  function dailyRows(today: string) {
    return db.prepare(
      "SELECT body FROM daily_sales WHERE day BETWEEN ? AND ? ORDER BY day DESC",
    ).all(today.slice(0, 7) + "-01", today).map((row) =>
      DailySale.parse(JSON.parse(String(row.body))),
    )
  }

  function dailySale(date: string) {
    const row = db.prepare("SELECT body FROM daily_sales WHERE day=?").get(date)
    return row && DailySale.parse(JSON.parse(String(row.body)))
  }

  function saveSale(record: DailySale) {
    db.prepare(
      "INSERT INTO daily_sales VALUES (?,?) ON CONFLICT(day) DO UPDATE SET body=excluded.body",
    ).run(record.date, JSON.stringify(DailySale.parse(record)))
  }

  function inCurrentMonth(date: string, today: string) {
    return date.slice(0, 7) === today.slice(0, 7) && date <= today
  }

  return {
    archived,
    queue(now = new Date()) {
      return tx(() => {
        settleBatches(now)
        const today = salesDate(now)
        return Queue.parse({ today, days: dailyRows(today) })
      })
    },
    saveDailySale(input: z.infer<typeof SaveDailySale>, now = new Date()) {
      return tx(() => {
        settleBatches(now)
        const { date, items, revision } = SaveDailySale.parse(input)
        const today = salesDate(now)
        if (!inCurrentMonth(date, today))
          throw new AppError(422, "SALES_DATE", "Choose a date in the current month up to today.")
        const sales = dailyRows(today)
        if (sales.some((sale) => sale.batchId))
          throw new AppError(409, "SALES_LOCKED", "This month already has a consolidated invoice.")
        const current = sales.find((sale) => sale.date === date)
        if ((current?.revision ?? 0) !== revision)
          throw new AppError(409, "SALES_CHANGED", "This date changed. Reopen the date to edit the latest sales.")
        let total: number
        try {
          total = dailyTotal(items)
          const otherTotal = sales.reduce((sum, row) => row.date === date ? sum : sum + row.total, 0)
          if (!Number.isSafeInteger(otherTotal + total)) throw new RangeError()
        } catch (error) {
          if (!(error instanceof RangeError)) throw error
          throw new AppError(422, "SALES_AMOUNT", "The sales amount is too large.")
        }
        const record = DailySale.parse({ date, items, total, revision: revision + 1 })
        saveSale(record)
        return record
      })
    },
    submitBatch(input: z.infer<typeof MonthlyBatchInput>, now = new Date()) {
      return tx(() => {
        mockOnly()
        settleBatches(now)
        const { days } = MonthlyBatchInput.parse(input)
        const today = salesDate(now)
        const profile = seller()
        if (profile.sstRegistered)
          throw new AppError(422, "BATCH_TAX", "The daily-sales demo supports the non-SST profile.")
        const sales = dailyRows(today)
        if (sales.some((sale) => sale.batchId))
          throw new AppError(409, "SALES_LOCKED", "This month already has a consolidated invoice.")
        const reviewed = new Map(days.map(({ date, revision }) => [date, revision]))
        if (sales.length !== reviewed.size || sales.some(({ date, revision }) => reviewed.get(date) !== revision))
          throw new AppError(409, "BATCH_CHANGED", "The monthly sales changed. Review the refreshed total.")
        const members = sales.map(({ date, revision, total }) => ({ date, revision, total }))
        const entries = sales.flatMap((sale) => sale.items)
        if (entries.length > 1000)
          throw new AppError(422, "BATCH_LIMIT", "The monthly invoice exceeds the simulator item limit.")
        const total = sales.reduce((sum, sale) => sum + sale.total, 0)
        const stamp = now.toISOString()
        const year = today.slice(0, 4)
        const seq = db.prepare(
          "INSERT INTO sequences VALUES(?,1) ON CONFLICT(year) DO UPDATE SET n=n+1 RETURNING n",
        ).get(year)
        const invoiceNo = "INV-" + year + "-" + String(seq!.n).padStart(4, "0")
        const enriched = enrich({
          draft: {
            source: "text",
            buyer: { type: "individual", name: "General Public", tin: "EI00000000010" },
            lines: entries.map(({ name, quantity, unitPrice }) => ({ description: name, qty: quantity, unitPrice, unit: "C62" })),
            totals: { currency: "MYR", subtotal: total, tax: 0, total },
            issueDate: stamp,
            confidence: {},
          },
          derivedFields: [],
        }, profile)
        const draft = CompleteOrder.parse(enriched.draft)
        const snap = SubmissionSnapshot.parse({ seller: profile, invoiceNo, draft, submittedAt: stamp })
        const entry = wrapUBL(buildUBL(snap), invoiceNo)
        const receipt = receive({ documents: [entry] }, now, true)
        snap.documentHash = entry.documentHash
        snap.submissionUID = receipt.submissionUID
        snap.uuid = receipt.acceptedDocuments[0]?.uuid
        snap.mockReason = receipt.rejectedDocuments[0]?.error.code
        const record = DraftRecord.parse({
          id: randomUUID(), invoiceNo, revision: 1, status: snap.uuid ? "submitted" : "invalid",
          route: "consolidation", batch: { month: today.slice(0, 7), days: members },
          draft, confirmed: {}, derivedFields: enriched.derivedFields, createdAt: stamp, updatedAt: stamp, snapshot: snap,
        })
        db.prepare("INSERT INTO drafts VALUES(?,?,?)").run(record.id, record.invoiceNo, JSON.stringify(record))
        if (snap.uuid) for (const sale of sales)
          saveSale({ ...sale, batchId: record.id, revision: sale.revision + 1 })
        return record
      })
    },
    correctSupplier: (
      id: string,
      input: z.infer<typeof RetrySupplierInput>,
      now = new Date(),
    ) =>
      tx(() => {
        const { revision, field, value } = RetrySupplierInput.parse(input),
          r = read(id)
        if (
          r.revision !== revision ||
          r.status !== "draft" ||
          r.retryOf === undefined ||
          r.snapshot
        )
          throw new AppError(
            409,
            "STALE_OR_LOCKED",
            "Reload the current correction.",
          )
        const valid = {
          tin: /^[A-Z]{1,2}\d{6,14}$/,
          brn: /^\d{12}$/,
          msic: /^\d{5}$/,
        }
        if (
          !valid[field].test(value) ||
          (field === "tin" && value === "EI00000000010")
        )
          throw new AppError(
            422,
            "INVALID_SUPPLIER_FIELD",
            "Check the supplier identifier format.",
          )
        r.retrySupplier = { ...r.retrySupplier, [field]: value }
        r.revision++
        r.updatedAt = now.toISOString()
        write(r)
        db.prepare(
          "UPDATE buyer_requests SET state='revoked' WHERE draftId=? AND state='pending' AND expiresAt>?",
        ).run(id, now.toISOString())
        return r
      }),
    attempts: (id: string) => {
      read(id)
      return Attempts.parse(
        db
          .prepare(
            "SELECT revision,json_extract(body,'$.snapshot') AS snap FROM rejected_revisions WHERE draftId=? ORDER BY revision DESC",
          )
          .all(id)
          .map((r) => {
            const s = SubmissionSnapshot.parse(JSON.parse(String(r.snap)))
            return {
              revision: r.revision,
              submittedAt: s.submittedAt,
              validatedAt: s.validatedAt,
              submissionUID: s.submissionUID,
              uuid: s.uuid,
              reason: s.mockReason,
            }
          }),
      )
    },
    reopenRejected: (id: string, revision: number, now = new Date()) =>
      tx(() => {
        const r = read(id)
        if (r.revision !== revision)
          throw new AppError(
            409,
            "STALE_REVISION",
            "Reload the latest invoice.",
          )
        if (r.batch || r.status !== "invalid" || !r.snapshot)
          throw new AppError(
            409,
            "NOT_REJECTED",
            "Only a rejected invoice can be reopened.",
          )
        db.prepare(
          "INSERT INTO rejected_revisions(draftId,revision,body) VALUES(?,?,?)",
        ).run(id, revision, JSON.stringify(r))
        const next = DraftRecord.parse({
          ...r,
          draft: r.snapshot.draft,
          snapshot: undefined,
          retryOf: revision,
          status: "draft",
          revision: revision + 1,
          updatedAt: now.toISOString(),
          route: assess(r.snapshot.draft, seller(), now, r.confirmed).route,
        })
        write(next)
        return next
      }),
    receive: (e: z.infer<typeof Envelope>, now = new Date()) =>
      tx(() => receive(e, now)),
    details: (uuid: string, now = new Date()) => {
      mockOnly()
      return details(uuid, now)
    },
    get: (id: string, now = new Date()) => tx(() => refresh(id, now)),
    settleAll: (now: Date) =>
      tx(() => {
        for (const r of db
          .prepare(
            "SELECT id FROM drafts WHERE json_extract(body,'$.status')='submitted'",
          )
          .all())
          refresh(String(r.id), now)
      }),
    status: (id: string, now = new Date()) =>
      tx(() => status(refresh(id, now))),
    submit: (id: string, revision: number, now = new Date()) =>
      tx(() => {
        mockOnly()
        const r = read(id),
          profile = invoiceSeller(r, seller())
        if (r.batchId || r.revision !== revision || r.status !== "draft" || r.snapshot)
          throw new AppError(
            409,
            "STALE_OR_LOCKED",
            "Reload the latest editable draft.",
          )
        if (!assess(r.draft, profile, now, r.confirmed).ready)
          throw new AppError(
            409,
            "NOT_READY",
            "Resolve the saved draft's checks first.",
          )
        const snap = SubmissionSnapshot.parse({
          draft: CompleteOrder.parse(r.draft),
          seller: profile,
          invoiceNo: r.invoiceNo,
          submittedAt: now.toISOString(),
        })
        const entry = wrapUBL(buildUBL(snap), r.invoiceNo)
        if (r.retryOf !== undefined) {
          const original = archived(id, r.retryOf).snapshot!
          // A shared profile edit is not a correction made on this invoice.
          // Compare the seller's explicit edits on the original profile as
          // well as the exact payload that would actually be submitted.
          const originalHash = original.documentHash ??
            wrapUBL(buildUBL(original), original.invoiceNo).documentHash
          const corrected = {
            ...snap,
            seller: { ...original.seller, ...r.retrySupplier },
          }
          if (
            originalHash === entry.documentHash ||
            originalHash === wrapUBL(buildUBL(corrected), r.invoiceNo).documentHash
          )
            throw new AppError(
              409,
              "UNCHANGED_RETRY",
              "Correct the rejected invoice data before retrying.",
            )
        }
        snap.documentHash = entry.documentHash
        const receipt = receive({ documents: [entry] }, now)
        snap.submissionUID = receipt.submissionUID
        snap.uuid = receipt.acceptedDocuments[0]?.uuid
        snap.mockReason = receipt.rejectedDocuments[0]?.error.code
        r.snapshot = snap
        r.status = snap.uuid ? "submitted" : "invalid"
        r.route = "individual"
        r.revision++
        r.updatedAt = now.toISOString()
        write(r)
        return status(r)
      }),
  }
}
