import { createHash, randomBytes, randomUUID } from "node:crypto"
import type { DatabaseSync } from "node:sqlite"
import { z } from "zod"
import { AppError } from "./errors"
import { assess } from "./rules"
import {
  BuyerContext,
  BuyerReceipt,
  BuyerReply,
  DraftRecord,
  RequestField,
  RequestHistory,
  RequestInput,
  RequestResult,
  RevokeInput,
  RevokeResult,
  type SellerProfile,
} from "./schemas"

const buyerTable = `CREATE TABLE IF NOT EXISTS buyer_requests (
  digest TEXT PRIMARY KEY, requestId TEXT UNIQUE NOT NULL, draftId TEXT NOT NULL, revision INTEGER NOT NULL, fields TEXT NOT NULL,
  createdAt TEXT NOT NULL, expiresAt TEXT NOT NULL, state TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS buyer_requests_draft ON buyer_requests(draftId, state);`
const fieldsSchema = z.array(RequestField).min(1)
const unavailable = () =>
  new AppError(410, "LINK_UNAVAILABLE", "Ask the seller for a new link.")
const hash = (token: string) => createHash("sha256").update(token).digest("hex")
const ttl = 30 * 60 * 1000
export function ensureBuyerTable(db: DatabaseSync) {
  const legacy = () => db.prepare("PRAGMA table_info(buyer_requests)").all()
    .some(column => column.name === "draft_id")
  if (!legacy()) {
    db.exec(buyerTable)
    return
  }
  db.exec("BEGIN IMMEDIATE")
  try {
    if (legacy()) {
      db.exec("ALTER TABLE buyer_requests RENAME TO buyer_requests_legacy")
      db.exec(buyerTable)
      const insert = db.prepare(`INSERT INTO buyer_requests
        (digest,requestId,draftId,revision,fields,createdAt,expiresAt,state)
        VALUES(?,?,?,?,?,?,?,?)`)
      for (const row of db.prepare("SELECT * FROM buyer_requests_legacy ORDER BY rowid").all()) {
        const createdAt = new Date(Date.parse(String(row.expires)) - ttl).toISOString()
        insert.run(row.digest, randomUUID(), row.draft_id, row.revision, row.fields,
          createdAt, row.expires, row.state === "replaced" ? "revoked" : row.state)
      }
      db.exec("DROP TABLE buyer_requests_legacy")
    }
    db.exec("COMMIT")
  } catch (error) {
    db.exec("ROLLBACK")
    throw error
  }
}
export function buyerOperations(
  db: DatabaseSync,
  transaction: <T>(fn: () => T) => T,
  get: (id: string) => DraftRecord,
  seller: () => SellerProfile,
) {
  function open(token: string, now: Date) {
    if (![32, 43].includes(token.length) || !/^[A-Za-z0-9_-]+$/.test(token)) throw unavailable()
    const digest = hash(token)
    const row = db
      .prepare(
        "SELECT draftId,revision,fields FROM buyer_requests WHERE digest=? AND state='pending' AND expiresAt>?",
      )
      .get(digest, now.toISOString())
    if (!row) throw unavailable()
    const record = get(String(row.draftId))
    if (
      record.revision !== Number(row.revision) ||
      record.status !== "draft" ||
      record.snapshot
    )
      throw unavailable()
    const profile = seller()
    const fields = fieldsSchema.parse(JSON.parse(String(row.fields)))
    const current = assess(
      record.draft,
      profile,
      now,
      record.confirmed,
    ).requestFields
    if (
      record.draft.buyer.type !== "business" ||
      fields.length !== current.length ||
      !fields.every((f) => current.includes(f))
    )
      throw unavailable()
    return { record, profile, fields, digest }
  }
  return {
    createRequest(
      id: string,
      input: z.infer<typeof RequestInput>,
      now = new Date(),
    ) {
      return transaction(() => {
        const { revision, lang } = RequestInput.parse(input)
        const record = get(id)
        if (
          record.revision !== revision ||
          record.status !== "draft" ||
          record.snapshot
        )
          throw new AppError(409, "STALE_REVISION", "Reload this draft.")
        const fields = assess(
          record.draft,
          seller(),
          now,
          record.confirmed,
        ).requestFields
        if (!fields.length || record.draft.totals.total === undefined)
          throw new AppError(409, "NO_REQUEST", "No eligible business request.")
        const base = URL.parse(
          process.env.APP_BASE_URL || "http://127.0.0.1:3000",
        )
        if (
          !base ||
          !["http:", "https:"].includes(base.protocol) ||
          base.username ||
          base.password ||
          base.pathname !== "/" ||
          base.search ||
          base.hash
        )
          throw new AppError(503, "BASE_URL", "Check the demo buyer origin.")
        const token = randomBytes(24).toString("base64url")
        const formUrl = base.origin + "/f/" + token + "?lang=" + lang
        const createdAt = now.toISOString(),
          expiresAt = new Date(+now + ttl).toISOString()
        db.prepare(
          "UPDATE buyer_requests SET state='revoked' WHERE draftId=? AND state='pending' AND expiresAt>?",
        ).run(id, createdAt)
        db.prepare(
          "INSERT INTO buyer_requests(digest,requestId,draftId,revision,fields,createdAt,expiresAt,state) VALUES(?,?,?,?,?,?,?,'pending')",
        ).run(
          hash(token),
          randomUUID(),
          id,
          revision,
          JSON.stringify(fields),
          createdAt,
          expiresAt,
        )
        return RequestResult.parse({
          formUrl,
          message: formUrl,
          waLink: null,
          fields,
          expiresAt,
        })
      })
    },
    revokeRequest(
      id: string,
      input: z.infer<typeof RevokeInput>,
      now = new Date(),
    ) {
      return transaction(() => {
        const { requestId, revision } = RevokeInput.parse(input)
        const changed = db
          .prepare(
            "UPDATE buyer_requests SET state='revoked' WHERE draftId=? AND requestId=? AND revision=? AND state='pending' AND expiresAt>?",
          )
          .run(id, requestId, revision, now.toISOString())
        if (changed.changes !== 1)
          throw new AppError(
            409,
            "NOT_PENDING",
            "Request is no longer pending.",
          )
        return RevokeResult.parse({ revoked: true })
      })
    },
    requestHistory(now = new Date()) {
      return RequestHistory.parse(
        db
          .prepare(
            `SELECT b.requestId,b.draftId,d.number invoiceNo,b.fields,b.createdAt,b.expiresAt,
        CASE WHEN b.state='pending' AND b.expiresAt<=? THEN 'expired' ELSE b.state END state
        FROM buyer_requests b JOIN drafts d ON d.id=b.draftId ORDER BY b.rowid DESC`,
          )
          .all(now.toISOString())
          .map((r) => ({ ...r, fields: JSON.parse(String(r.fields)) })),
      )
    },
    buyerContext(token: string, now = new Date()) {
      return transaction(() => {
        const { record, profile, fields } = open(token, now)
        return BuyerContext.parse({
          sellerName: profile.name,
          invoiceNo: record.invoiceNo,
          total: record.draft.totals.total,
          fields,
        })
      })
    },
    buyerReply(
      token: string,
      input: z.infer<typeof BuyerReply>,
      now = new Date(),
    ) {
      return transaction(() => {
        const { record, profile, fields, digest } = open(token, now)
        const parsed = BuyerReply.safeParse(input)
        if (!parsed.success)
          throw new AppError(
            400,
            "INVALID_INPUT",
            "Consent and requested values are required.",
          )
        const { values } = parsed.data
        if (
          Object.keys(values).length !== fields.length ||
          fields.some((f) => !values[f])
        )
          throw new AppError(
            422,
            "REQUEST_FIELDS",
            "Enter exactly the requested fields.",
          )
        const draft = structuredClone(record.draft),
          confirmed = { ...record.confirmed }
        for (const f of fields) {
          const value = values[f]!
          if (f === "buyer.tin") draft.buyer.tin = value
          else draft.buyer.brn = value
          confirmed[f] = value
        }
        const checked = assess(draft, profile, now, confirmed)
        if (checked.requestFields.length)
          throw new AppError(
            422,
            "INVALID_IDENTIFIER",
            "Check the requested identifier format.",
          )
        const next = DraftRecord.parse({
          ...record,
          draft,
          confirmed,
          derivedFields: record.derivedFields.filter(
            (f) => !fields.some((field) => field === f),
          ),
          route: checked.route,
          revision: record.revision + 1,
          updatedAt: now.toISOString(),
        })
        db.prepare("UPDATE drafts SET body=? WHERE id=?").run(
          JSON.stringify(next),
          record.id,
        )
        db.prepare(
          "UPDATE buyer_requests SET state='completed' WHERE digest=?",
        ).run(digest)
        return BuyerReceipt.parse({ received: true })
      })
    },
  }
}
