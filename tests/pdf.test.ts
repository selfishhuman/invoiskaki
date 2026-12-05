import { beforeEach, afterEach, expect, it, vi } from "vitest"
import { PDFDocument } from "pdf-lib"
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fixtures } from "@/lib/fixtures"
import { withStore } from "@/lib/store"
import { invoicePDF } from "@/lib/pdf/invoice"
import { Preview, WIDTH, HEIGHT } from "@/lib/pdf/types"
import { formatRM, toSen } from "@/lib/money"
import { buildUBL } from "@/lib/mock/ubl"
import { GET } from "@/app/api/drafts/[id]/pdf/route"
const now = new Date("2026-12-05T03:00:00Z")
let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ik-d3-"))
  vi.stubEnv("INVOISKAKI_DATA_DIR", dir)
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(now)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})
const call = (id: string, q = "") =>
  GET(new Request("http://localhost/api/drafts/" + id + "/pdf" + q), {
    params: Promise.resolve({ id }),
  })
async function draft(n: number) {
  const { draft, derivedFields } = (await fixtures())[n - 1]
  return withStore((s) => s.create({ draft, derivedFields }, now))
}
function evidence(name: string, bytes: Uint8Array) {
  if (process.env.IK_PDF_EVIDENCE === "1") {
    const path = join(".data", "pdf-qa")
    mkdirSync(path, { recursive: true })
    writeFileSync(join(path, name + ".pdf"), bytes)
  }
}
it.each([1, 6])(
  "exports fixture %i using the same totals as UBL and the frozen seller",
  async (n) => {
    let r = await draft(n)
    if (n === 6) {
      const out = withStore((s) =>
        s.createRequest(r.id, { revision: r.revision, lang: "ms" }, now),
      )
      withStore((s) =>
        s.buyerReply(
          new URL(out.formUrl).pathname.slice(3),
          { consent: true, values: { "buyer.tin": "C20000001111" } },
          now,
        ),
      )
      r = withStore((s) => s.get(r.id))
    }
    const lang = n === 1 ? "en" : "ms"
    withStore((s) => s.submit(r.id, r.revision, now))
    const pending = Preview.parse(
      await (await call(r.id, "?view=preview")).json(),
    )
    expect(
      pending.pages
        .flat()
        .some((o) => o.kind === "text" && o.s === "Submitted · pending"),
    ).toBe(true)
    vi.setSystemTime(+now + 4000)
    const snap = withStore((s) => s.get(r.id)).snapshot!
    const expected = formatRM(
      toSen(
        String(
          buildUBL(snap).Invoice[0].LegalMonetaryTotal[0].PayableAmount[0]._,
        ),
      ),
    )
    const options = "?view=download&lang=" + lang
    const before = await call(r.id, options)
    const original = new Uint8Array(await before.arrayBuffer())
    withStore((s) => s.patchSeller({ name: "Edited seller" }))
    const data = Preview.parse(
      await (await call(r.id, "?view=preview&lang=" + lang)).json(),
    )
    const words = data.pages
      .flat()
      .flatMap((op) => (op.kind === "text" ? [op.s] : []))
    for (const str of [expected, snap.seller.name, snap.invoiceNo])
      expect(words).toContain(str)
    expect(words.join(" ")).toContain(snap.uuid!)
    expect(words.join(" ")).not.toContain("Edited seller")
    expect(Buffer.compare(original, Buffer.from(data.base64, "base64"))).toBe(0)
    expect(before.headers.get("content-disposition")).toContain("attachment")
    expect(before.headers.get("content-type")).toBe("application/pdf")
    expect(before.headers.get("cache-control")).toContain("no-store")
    const pdf = await PDFDocument.load(original)
    expect(pdf.getPages()[0].getSize()).toEqual({
      width: WIDTH,
      height: HEIGHT,
    })
    expect(pdf.getPageCount()).toBe(data.pages.length)
    evidence("fixture-" + n, original)
  },
)
it("paginates long descriptions, repeats headings and keeps every command inside the page", async () => {
  const r = await draft(1),
    first = r.draft.lines[0]
  r.draft.lines = Array.from({ length: 42 }, (_, i) => ({
    ...first,
    description:
      "Item " +
      (i + 1) +
      " " +
      (i === 12
        ? "LongWord".repeat(42)
        : "Catering and delivery for the morning session"),
    qty: 1,
    unitPrice: 1050,
    discount: 50,
  }))
  r.draft.totals = { currency: "MYR", subtotal: 42000, tax: 0, total: 42000 }
  const { pages, bytes } = await invoicePDF(
    r,
    withStore((s) => s.seller()),
    "en",
  )
  expect(pages.length).toBeGreaterThan(2)
  for (const [i, ops] of pages.entries()) {
    const labels = ops.flatMap((op) => (op.kind === "text" ? [op.s] : []))
    for (const s of [
      "DEMO · No filing",
      "DRAFT",
      r.invoiceNo,
      i + 1 + " / " + pages.length,
    ])
      expect(labels).toContain(s)
    if (labels.some((s) => s.includes("Class ")))
      expect(labels).toContain("Item / classification")
    for (const op of ops) {
      expect(op.x).toBeGreaterThanOrEqual(0)
      expect(op.y).toBeGreaterThanOrEqual(0)
      expect(op.y).toBeLessThan(HEIGHT)
      if (op.kind === "text")
        expect(op.x + op.width).toBeLessThanOrEqual(WIDTH - 30)
    }
  }
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(pages.length)
  evidence("long-draft", bytes)
})
it("preserves stated draft totals, missing values and rejects unsupported glyphs explicitly", async () => {
  const r = await draft(4),
    s = withStore((s) => s.seller())
  const { pages } = await invoicePDF(r, s, "en")
  const text = pages
    .flat()
    .flatMap((o) => (o.kind === "text" ? [o.s] : []))
    .join(" ")
  expect(text).toContain("DRAFT")
  expect(text).toContain("RM265.00")
  delete r.draft.totals.total
  expect(
    (await invoicePDF(r, s, "ms")).pages
      .flat()
      .some((o) => o.kind === "text" && o.s === "—"),
  ).toBe(true)
  r.draft.buyer.name = "茶"
  await expect(invoicePDF(r, s, "en")).rejects.toMatchObject({
    code: "PDF_GLYPH",
  })
})
it("keeps inactive statuses explicit and rejects missing snapshots or invalid request options", async () => {
  const r = await draft(1),
    s = withStore((db) => db.seller())
  await expect(
    invoicePDF({ ...r, status: "valid" }, s, "en"),
  ).rejects.toMatchObject({ status: 409 })
  withStore((db) => db.submit(r.id, 1, now))
  const saved = withStore((db) => db.get(r.id))
  for (const [status, label] of [
    ["invalid", "Mock invalid"],
    ["cancelled", "Cancelled"],
  ] as const) {
    const { pages } = await invoicePDF({ ...saved, status }, s, "en")
    expect(pages.flat().some((o) => o.kind === "text" && o.s === label)).toBe(
      true,
    )
  }
  expect((await call(r.id, "?view=other")).status).toBe(400)
  expect((await call("bad")).status).toBe(400)
})
