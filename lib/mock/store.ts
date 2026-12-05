import { randomBytes } from "node:crypto"
import type { DatabaseSync } from "node:sqlite"
import { z } from "zod"
import { AppError } from "../errors"
import { assess } from "../rules"
import {
  CompleteOrder,
  DraftRecord,
  SubmissionSnapshot,
  SubmissionStatus,
  type SellerProfile,
} from "../schemas"
import { buildUBL, wrapUBL, sha } from "./ubl"
import { Envelope, examine, MAX_BODY } from "./verify"

export const mockTables = `CREATE TABLE IF NOT EXISTS mock_batches(uid TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, received INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS mock_fingerprints ON mock_batches(fingerprint,received);
CREATE TABLE IF NOT EXISTS mock_documents(uuid TEXT PRIMARY KEY,batch TEXT NOT NULL,code TEXT NOT NULL,document TEXT NOT NULL,readyAt INTEGER NOT NULL,reason TEXT);
CREATE TABLE IF NOT EXISTS mock_rejections(batch TEXT NOT NULL,code TEXT NOT NULL,reason TEXT NOT NULL);`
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
export function mockOperations(
  db: DatabaseSync,
  tx: Tx,
  read: (id: string) => DraftRecord,
  seller: () => SellerProfile,
) {
  function receive(input: z.infer<typeof Envelope>, now: Date) {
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
      const check = examine(entry, now)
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
      snap.mockReason = d.reason
      write(r)
    }
    return r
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
  return {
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
          profile = seller()
        if (r.revision !== revision || r.status !== "draft" || r.snapshot)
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
        const receipt = receive(
          { documents: [wrapUBL(buildUBL(snap), r.invoiceNo)] },
          now,
        )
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
