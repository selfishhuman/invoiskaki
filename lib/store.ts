import { ReceiptMime, type ReceiptFile } from "./receipt"
import { randomUUID } from "node:crypto"
import { mkdirSync } from "node:fs"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"
import { isDeepStrictEqual } from "node:util"
import {
  CreateDraft,
  ReviewAction,
  DraftRecord,
  SellerPatch,
  SellerProfile,
  Summary,
  UpdateDraft,
} from "./schemas"
import { AppError } from "./errors"
import { enrich } from "./enrich"
import receipt04 from "../fixtures/04-handwritten-receipt.expected.json"
import { reviewChange } from "./review-change"
import { afterRemoval } from "./line-change"
import { assess, routeFor } from "./rules"
import { buyerOperations, buyerTable } from "./buyer-requests"
import { mockOperations, mockTables } from "./mock/store"

// Synthetic profile. TODO(lead) verify the demo MSIC before any real integration.
const seed = SellerProfile.parse({
  name: "Katering Contoh Sdn Bhd",
  tin: "C20000000099",
  brn: "202301000099",
  msic: "56210",
  msicDescription: "Event catering",
  sstRegistered: false,
  regime: "full",
  address: {
    line1: "1 Jalan Contoh",
    city: "Shah Alam",
    postcode: "40000",
    state: "10",
    country: "MYS",
  },
  phone: "+60000000000",
  email: "aida@example.invalid",
})

function fieldAt(root: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (obj, key) =>
        obj && typeof obj === "object" && Object.hasOwn(obj, key)
          ? Reflect.get(obj, key)
          : undefined,
      root,
    )
}

export function withStore<T>(
  work: (store: ReturnType<typeof operations>) => T,
  directory = process.env.INVOISKAKI_DATA_DIR || ".data",
): T {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(path.join(directory, "invoiskaki.sqlite"))
  try {
    db.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS seller (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS drafts (id TEXT PRIMARY KEY, number TEXT UNIQUE NOT NULL, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS receipt_sources (draftId TEXT PRIMARY KEY, mime TEXT NOT NULL, original BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS sequences (year TEXT PRIMARY KEY, n INTEGER NOT NULL);`)
    db.exec(buyerTable)
    db.exec(mockTables)
    db.prepare("INSERT OR IGNORE INTO seller VALUES(1,?)").run(
      JSON.stringify(seed),
    )
    return work(operations(db))
  } finally {
    db.close()
  }
}

function operations(db: DatabaseSync) {
  function transaction<T>(fn: () => T): T {
    db.exec("BEGIN IMMEDIATE")
    try {
      const result = fn()
      db.exec("COMMIT")
      return result
    } catch (error) {
      db.exec("ROLLBACK")
      throw error
    }
  }
  function seller() {
    const row = db.prepare("SELECT body FROM seller WHERE id=1").get()
    return SellerProfile.parse(JSON.parse(String(row?.body)))
  }
  function get(id: string) {
    const row = db.prepare("SELECT body FROM drafts WHERE id=?").get(id)
    if (!row) throw new AppError(404, "NOT_FOUND", "Draft not found.")
    const record = DraftRecord.parse(JSON.parse(String(row.body)))
    if (record.status === "draft" && !record.batchId)
      record.route = routeFor(record.draft, seller())
    return record
  }
  function persist(
    id: string,
    input: UpdateDraft,
    now: Date,
    calculated: string[] = [],
    removedLine?: number,
  ) {
    const { revision, draft, confirmed } = UpdateDraft.parse(input)
    const current = get(id)
    if (current.revision !== revision)
      throw new AppError(
        409,
        "STALE_REVISION",
        "Reload the latest draft before saving.",
      )
    if (current.status !== "draft" || current.snapshot || current.batchId)
      throw new AppError(409, "LOCKED", "This invoice is locked.")
    const matches = Object.fromEntries(
      Object.entries(confirmed).filter(([field, value]) =>
        isDeepStrictEqual(fieldAt(draft, field), value),
      ),
    )
    const derivedFields =
      removedLine !== undefined
        ? current.derivedFields.flatMap(
            (field) => afterRemoval(field, removedLine) ?? [],
          )
        : current.derivedFields.filter((field) =>
            isDeepStrictEqual(
              fieldAt(current.draft, field),
              fieldAt(draft, field),
            ),
          )
    const next = DraftRecord.parse({
      ...current,
      draft,
      confirmed: matches,
      derivedFields: [...new Set([...derivedFields, ...calculated])],
      route: routeFor(draft, seller()),
      revision: revision + 1,
      updatedAt: now.toISOString(),
    })
    db.prepare("UPDATE drafts SET body=? WHERE id=?").run(
      JSON.stringify(next),
      id,
    )
    db.prepare(
      "UPDATE buyer_requests SET state='revoked' WHERE draftId=? AND state='pending' AND expiresAt>?",
    ).run(id, now.toISOString())
    return next
  }
  const mock = mockOperations(db, transaction, get, seller)
  return {
    ...buyerOperations(db, transaction, get, seller),
    seller,
    ...mock,
    patchSeller(input: SellerPatch) {
      return transaction(() => {
        const next = SellerProfile.parse({
          ...seller(),
          ...SellerPatch.parse(input),
        })
        db.prepare("UPDATE seller SET body=? WHERE id=1").run(
          JSON.stringify(next),
        )
        return next
      })
    },
    list(now = new Date()): Summary[] {
      mock.settleAll(now)
      const profile = seller()
      return db
        .prepare("SELECT body FROM drafts ORDER BY rowid DESC")
        .all()
        .map((row) => {
          const member = DraftRecord.parse(JSON.parse(String(row.body)))
          const {
            id,
            invoiceNo,
            revision,
            status,
            route,
            createdAt,
            updatedAt,
            draft,
            confirmed,
            snapshot,
          } = member
          const checks =
            status === "draft" && !member.batchId
              ? assess(draft, profile, now, confirmed)
              : undefined
          const blocker =
            checks?.issues.find((i) => i.severity === "error") ??
            checks?.issues.find(
              (i) =>
                i.code === "USE_GENERAL_TIN" || i.code === "LOW_CONFIDENCE",
            )
          return Summary.parse({
            id,
            invoiceNo,
            revision,
            status,
            route: checks?.route ?? route,
            buyerType: draft.buyer.type,
            createdAt,
            batchId: member.batchId,
            isBatch: member.batch ? true : undefined,
            needsAction: !!blocker || status === "invalid",
            reason: blocker?.code,
            mockRef: snapshot?.uuid,
            updatedAt,
            buyerName: draft.buyer.name,
            total: draft.totals.total,
          })
        })
    },
    originalReceipt(id:string):ReceiptFile | undefined {
      const row=db.prepare("SELECT mime,original FROM receipt_sources WHERE draftId=?").get(id)
      if(!row || !(row.original instanceof Uint8Array)) return
      return {mime:ReceiptMime.parse(row.mime),bytes:row.original}
    },
    create(input: CreateDraft, now = new Date(), source?:ReceiptFile) {
      const captured = CreateDraft.parse(input)
      const stamp = now.toISOString()
      const year = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kuala_Lumpur",
        year: "numeric",
      }).format(now)
      return transaction(() => {
        const profile = seller()
        const { draft, derivedFields } = enrich(captured, profile)
        const seq = db
          .prepare(
            "INSERT INTO sequences VALUES(?,1) ON CONFLICT(year) DO UPDATE SET n=n+1 RETURNING n",
          )
          .get(year)
        const invoiceNo = "INV-" + year + "-" + String(seq!.n).padStart(4, "0")
        const record = DraftRecord.parse({
          id: randomUUID(),
          invoiceNo,
          revision: 1,
          draft: { ...draft, issueDate: stamp },
          confirmed: {},
          capture: {
            total: captured.derivedFields.includes("totals.total")
              ? undefined
              : captured.draft.totals.total,
            receipt04: !source && isDeepStrictEqual(captured.draft, receipt04),
            ...(source ? {receiptMime:source.mime} : {}),
          },
          derivedFields,
          route: routeFor(draft, profile),
          status: "draft",
          createdAt: stamp,
          updatedAt: stamp,
        })
        db.prepare("INSERT INTO drafts VALUES(?,?,?)").run(
          record.id,
          invoiceNo,
          JSON.stringify(record),
        )
        if(source) db.prepare("INSERT INTO receipt_sources VALUES(?,?,?)").run(record.id,source.mime,source.bytes)
        return record
      })
    },
    update(id: string, input: UpdateDraft, now = new Date()) {
      return transaction(() => persist(id, input, now))
    },
    review(
      id: string,
      input: ReturnType<typeof ReviewAction.parse>,
      now = new Date(),
    ) {
      return transaction(() => {
        const current = get(id),
          action = ReviewAction.parse(input)
        if (current.revision !== action.revision)
          throw new AppError(
            409,
            "STALE_REVISION",
            "Reload the latest draft before reviewing.",
          )
        if (current.status !== "draft" || current.snapshot)
          throw new AppError(409, "LOCKED", "This invoice is locked.")
        const change = reviewChange(current, action, seller(), now)
        return persist(
          id,
          {
            revision: action.revision,
            draft: change.draft,
            confirmed: change.confirmed,
          },
          now,
          change.calculated,
          action.action === "removeLine" ? action.index : undefined,
        )
      })
    },
  }
}
