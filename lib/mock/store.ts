import { BatchSelection, eligible, Queue } from "../batch"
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

export const mockTables = `CREATE TABLE IF NOT EXISTS mock_batches(uid TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, received INTEGER NOT NULL);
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
    for(const m of r.batch?.orders ?? []) {
      const source=read(m.id)
      if(source.batchId===r.id) write({...source,batchId:undefined,revision:source.revision+1,updatedAt:now.toISOString()})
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
  return {
    archived,
    queue(now=new Date()) {
      return tx(()=>{
        settleBatches(now)
        const profile=seller()
        const orders=db.prepare("SELECT body FROM drafts WHERE json_extract(body,'$.status')='draft' ORDER BY rowid DESC").all().flatMap(row=>{
          const q=eligible(DraftRecord.parse(JSON.parse(String(row.body))),profile,now)
          return q ? [q] : []
        })
        return Queue.parse({orders})
      })
    },
    submitBatch(input:z.infer<typeof BatchSelection>,now=new Date()) {
      return tx(()=>{
        mockOnly()
        settleBatches(now)
        const {month,orders}=BatchSelection.parse(input), profile=seller(), stamp=now.toISOString()
        const records=orders.map(m=>read(m.id))
        const members=records.map((r,i)=>{
          const q=eligible(r,profile,now)
          if(!q || q.revision!==orders[i].revision || q.day.slice(0,7)!==month)
            throw new AppError(409,"BATCH_CHANGED","Reload the queue and review the selected orders.")
          return q
        })
        const total=members.reduce((v,m)=>v+m.total,0), lines=records.flatMap(r=>r.draft.lines)
        if(!Number.isSafeInteger(total)||lines.length>1000) throw new AppError(422,"BATCH_LIMIT","Choose fewer orders.")
        const year=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kuala_Lumpur",year:"numeric"}).format(now)
        const seq=db.prepare("INSERT INTO sequences VALUES(?,1) ON CONFLICT(year) DO UPDATE SET n=n+1 RETURNING n").get(year)
        const invoiceNo="INV-"+year+"-"+String(seq!.n).padStart(4,"0")
        const draft=CompleteOrder.parse({source:"text",buyer:{type:"individual",name:"General Public",tin:"EI00000000010"},lines,totals:{currency:"MYR",subtotal:total,tax:0,total},issueDate:stamp,confidence:{}})
        const snap=SubmissionSnapshot.parse({seller:profile,invoiceNo,draft,submittedAt:stamp})
        const entry=wrapUBL(buildUBL(snap),invoiceNo), receipt=receive({documents:[entry]},now,true)
        snap.documentHash=entry.documentHash
        snap.submissionUID=receipt.submissionUID
        snap.uuid=receipt.acceptedDocuments[0]?.uuid
        snap.mockReason=receipt.rejectedDocuments[0]?.error.code
        const r=DraftRecord.parse({id:randomUUID(),invoiceNo,revision:1,status:snap.uuid?"submitted":"invalid",route:"consolidation",batch:{month,orders:members},draft,confirmed:{},derivedFields:[],createdAt:stamp,updatedAt:stamp,snapshot:snap})
        db.prepare("INSERT INTO drafts VALUES(?,?,?)").run(r.id,r.invoiceNo,JSON.stringify(r))
        if(snap.uuid) for(const source of records) write({...source,route:"consolidation",batchId:r.id,revision:source.revision+1,updatedAt:stamp})
        return r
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
