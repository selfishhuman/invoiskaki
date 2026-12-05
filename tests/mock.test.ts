import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createHash } from "node:crypto"
import { fixtures } from "@/lib/fixtures"
import { withStore } from "@/lib/store"
import { SubmissionSnapshot } from "@/lib/schemas"
import { buildUBL, wrapUBL } from "@/lib/mock/ubl"
import { MAX_BODY, MAX_DOC } from "@/lib/mock/verify"
import { POST as send } from "@/app/api/drafts/[id]/submit/route"
import { GET as poll } from "@/app/api/drafts/[id]/status/route"
import { POST as mock } from "@/app/api/v1.0/documentsubmissions/route"
import { GET as details } from "@/app/api/v1.0/documents/[uuid]/details/route"
const now = new Date("2026-12-05T03:00:00Z")
let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ik-d2-"))
  vi.stubEnv("INVOISKAKI_DATA_DIR", dir)
  vi.stubEnv("SUBMISSION_MODE", "mock")
  vi.useFakeTimers()
  vi.setSystemTime(now)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})
const req = (data: unknown) =>
  new Request("http://127.0.0.1/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  })
const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
async function draft(n: number) {
  const { draft, derivedFields } = (await fixtures())[n - 1]
  return withStore((s) => s.create({ draft, derivedFields }, now))
}
async function sample() {
  const r = await draft(1),
    s = withStore((s) => s.seller()),
    snapshot = SubmissionSnapshot.parse({
      invoiceNo: r.invoiceNo,
      draft: r.draft,
      seller: s,
      submittedAt: now.toISOString(),
    })
  return { r, s, doc: buildUBL(snapshot) }
}
const byId = (uuid: string) =>
  details(new Request("http://localhost"), {
    params: Promise.resolve({ uuid }),
  })
it("01 creates deterministic unsigned UBL using exact bytes, MYR and integer-sen line totals", async () => {
  const { r, doc } = await sample()
  expect(doc).toMatchSnapshot()
  const entry = wrapUBL(doc, r.invoiceNo),
    bytes = Buffer.from(entry.document, "base64")
  expect(bytes.toString("utf8")).toBe(JSON.stringify(doc))
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(
    entry.documentHash,
  )
  expect(doc.Invoice[0].LegalMonetaryTotal[0].PayableAmount[0]._).toBe(890)
})
it("01 returns 202, then a terminal mock result, locks edits and retains the original seller and invoice", async () => {
  const { r, s } = await sample()
  const first = await send(req({ revision: r.revision }), ctx(r.id))
  expect(first.status).toBe(202)
  const accepted = await first.json()
  expect(accepted).toMatchObject({
    status: "submitted",
    uuid: expect.stringMatching(/^[A-Za-z0-9]{26}$/),
  })
  expect((await (await byId(accepted.uuid)).json()).status).toBe("Submitted")
  expect((await send(req({ revision: 1 }), ctx(r.id))).status).toBe(409)
  expect(() =>
    withStore((db) =>
      db.update(r.id, { revision: 2, draft: r.draft, confirmed: {} }),
    ),
  ).toThrow(/locked/i)
  withStore((db) => db.patchSeller({ name: "Changed after submission" }))
  vi.setSystemTime(+now + 4000)
  expect(
    await (await poll(new Request("http://localhost"), ctx(r.id))).json(),
  ).toMatchObject({
    status: "valid",
    uuid: accepted.uuid,
    validatedAt: new Date(+now + 3000).toISOString(),
  })
  expect((await (await byId(accepted.uuid)).json()).status).toBe("Valid")
  const saved = withStore((db) => db.get(r.id))
  expect(saved.snapshot).toMatchObject({
    draft: r.draft,
    seller: s,
    invoiceNo: r.invoiceNo,
  })
  expect(withStore((db) => db.list())[0]).toMatchObject({
    status: "valid",
    mockRef: accepted.uuid,
  })
  expect(withStore((db) => db.get(r.id)).revision).toBe(saved.revision)
})
it("preserves Unicode text and subtracts a line discount exactly once", async () => {
  const r = await draft(1),
    d = structuredClone(r.draft)
  d.lines[0].description = "Kuih · 茶"
  d.lines[0].discount = 125
  d.totals.subtotal! -= 125
  d.totals.total! -= 125
  const doc = buildUBL(
    SubmissionSnapshot.parse({
      invoiceNo: r.invoiceNo,
      draft: d,
      seller: withStore((s) => s.seller()),
      submittedAt: now.toISOString(),
    }),
  )
  const entry = wrapUBL(doc, r.invoiceNo)
  expect(Buffer.from(entry.document, "base64").toString("utf8")).toContain(
    "Kuih · 茶",
  )
  expect(doc.Invoice[0].InvoiceLine[0].AllowanceCharge?.[0].Amount[0]._).toBe(
    1.25,
  )
  expect(doc.Invoice[0].LegalMonetaryTotal[0].PayableAmount[0]._).toBe(888.75)
  const result = await mock(req({ documents: [entry] }))
  expect(result.status).toBe(202)
  const uuid = (await result.json()).acceptedDocuments[0].uuid
  vi.setSystemTime(+now + 3000)
  expect((await (await byId(uuid)).json()).status).toBe("Valid")
})
it("retains an asynchronous invalid reason on the saved invoice", async () => {
  const r = await draft(1)
  withStore((s) => s.patchSeller({ tin: "invalid-demo-value" }))
  expect((await send(req({ revision: 1 }), ctx(r.id))).status).toBe(202)
  vi.setSystemTime(+now + 4000)
  expect(
    await (await poll(new Request("http://localhost"), ctx(r.id))).json(),
  ).toMatchObject({ status: "invalid", reason: "PARTY_IDENTITY" })
  expect(withStore((s) => s.get(r.id)).snapshot?.mockReason).toBe(
    "PARTY_IDENTITY",
  )
})
it("rechecks missing TIN, wrong totals, stale revision and both consolidation regimes on the server", async () => {
  for (const n of [6, 4, 3]) {
    const r = await draft(n)
    expect((await send(req({ revision: 1 }), ctx(r.id))).status).toBe(409)
    expect(withStore((s) => s.get(r.id)).snapshot).toBeUndefined()
    if (n === 3) {
      withStore((s) => s.patchSeller({ regime: "relaxation" }))
      expect((await send(req({ revision: 1 }), ctx(r.id))).status).toBe(409)
    }
  }
  const r = await draft(1)
  expect((await send(req({ revision: 9 }), ctx(r.id))).status).toBe(409)
  expect(
    (await send(req({ revision: 1, ready: true }), ctx(r.id))).status,
  ).toBe(400)
})
it("keeps mixed accept/reject results and enforces duplicate windows across store connections", async () => {
  const { r, doc } = await sample(),
    entry = wrapUBL(doc, r.invoiceNo)
  const mixed = {
    documents: [entry, { ...entry, documentHash: "0".repeat(64) }],
  }
  const response = await mock(req(mixed))
  expect(response.status).toBe(202)
  const receipt = await response.json()
  expect(receipt.acceptedDocuments).toHaveLength(1)
  expect(receipt.rejectedDocuments[0].error.code).toBe("DOCUMENT_INTEGRITY")
  vi.setSystemTime(+now + 1000)
  const duplicate = await mock(req(mixed))
  expect(duplicate.status).toBe(422)
  expect(duplicate.headers.get("retry-after")).toBe("599")
  vi.setSystemTime(+now + 600000)
  expect((await mock(req(mixed))).status).toBe(202)
  const wrong = await mock(
    req({ documents: [{ ...entry, codeNumber: "another reference" }] }),
  )
  expect(wrong.status).toBe(400)
  expect((await wrong.json()).rejectedDocuments[0].error.code).toBe(
    "REFERENCE_MISMATCH",
  )
})
it("independently identifies altered totals, party identity and issue time in rehashed documents", async () => {
  const { r, doc } = await sample()
  for (const reason of [
    "INVOICE_TOTAL",
    "LINE_TOTAL",
    "PARTY_IDENTITY",
    "ISSUE_TIME",
  ]) {
    vi.setSystemTime(now)
    const changed = structuredClone(doc),
      i = changed.Invoice[0]
    if (reason === "INVOICE_TOTAL")
      i.LegalMonetaryTotal[0].PayableAmount[0]._ += 1
    if (reason === "LINE_TOTAL") i.InvoiceLine[0].LineExtensionAmount[0]._ += 1
    if (reason === "PARTY_IDENTITY")
      i.AccountingSupplierParty[0].Party[0].PartyIdentification[0].ID[0]._ =
        "not-an-id"
    if (reason === "ISSUE_TIME") i.IssueDate[0]._ = "2026-11-15"
    const response = await mock(
      req({ documents: [wrapUBL(changed, r.invoiceNo)] }),
    )
    expect(response.status).toBe(202)
    const uuid = (await response.json()).acceptedDocuments[0].uuid
    expect(await (await byId(uuid)).json()).toMatchObject({
      status: "Submitted",
    })
    vi.setSystemTime(+now + 4000)
    expect(await (await byId(uuid)).json()).toMatchObject({
      status: "Invalid",
      reason,
    })
  }
})
it("rejects unsupported format, oversized requests/documents, malformed structure and unknown mock references", async () => {
  const { r, doc } = await sample(),
    entry = wrapUBL(doc, r.invoiceNo)
  expect(
    (
      await mock(
        req({
          documents: Array.from({ length: 101 }, () => ({
            ...entry,
            document: "x",
          })),
        }),
      )
    ).status,
  ).toBe(400)
  expect((await mock(req({ extra: "a".repeat(MAX_BODY) }))).status).toBe(413)
  for (const [e, code] of [
    [{ ...entry, format: "XML" }, "UNSUPPORTED_FORMAT"],
    [
      { ...entry, document: Buffer.alloc(MAX_DOC + 1).toString("base64") },
      "DOCUMENT_TOO_LARGE",
    ],
    [
      {
        ...entry,
        document: Buffer.from("{}").toString("base64"),
        documentHash: createHash("sha256").update("{}").digest("hex"),
      },
      "UBL_STRUCTURE",
    ],
  ] as const) {
    const response = await mock(req({ documents: [e] }))
    expect(response.status).toBe(400)
    expect((await response.json()).rejectedDocuments[0].error.code).toBe(code)
  }
  expect((await byId("not-a-mock-reference")).status).toBe(404)
})
