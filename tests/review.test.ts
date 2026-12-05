import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fixtures } from "@/lib/fixtures"
import { withStore } from "@/lib/store"
import { assess } from "@/lib/rules"
import { DraftRecord } from "@/lib/schemas"
import { GET as receipt } from "@/app/api/drafts/[id]/receipt/route"
import { POST } from "@/app/api/drafts/[id]/review/route"
let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ik-review-"))
  vi.stubEnv("INVOISKAKI_DATA_DIR", dir)
})
afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})
async function fresh(n = 4) {
  const { draft, derivedFields } = (await fixtures())[n - 1]
  return withStore((s) => s.create({ draft, derivedFields }))
}
const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const post = (id: string, input: unknown) =>
  POST(
    new Request("http://localhost", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
    ctx(id),
  )
const get = (id: string) => withStore((s) => s.get(id))
const fix = { action: "fix", code: "TOTAL_MISMATCH", field: "totals.total" }
const checks = (r: DraftRecord) =>
  withStore((s) => assess(r.draft, s.seller(), new Date(), r.confirmed))
it("04 keeps the original receipt and RM265, and applies exactly the recomputed RM255 fix", async () => {
  const r = await fresh()
  expect(r.capture).toEqual({ receipt04: true, total: 26500 })
  expect(r.draft.totals.total).toBe(26500)
  const image = await receipt(new Request("http://localhost"), ctx(r.id))
  expect(image.headers.get("content-type")).toBe("image/png")
  expect((await image.arrayBuffer()).byteLength).toBeGreaterThan(1000)
  expect((await post(r.id, { ...fix, revision: 1, value: 1 })).status).toBe(400)
  const corrected = DraftRecord.parse(
    await (await post(r.id, { ...fix, revision: 1 })).json(),
  )
  expect(corrected.draft.totals).toEqual({
    currency: "MYR",
    subtotal: 25500,
    tax: 0,
    total: 25500,
  })
  expect(corrected.derivedFields.sort()).toEqual([
    "totals.subtotal",
    "totals.total",
  ])
  expect(get(r.id).capture).toEqual(r.capture)
  const v = checks(corrected)
  expect(v.ready).toBe(false)
  expect(
    v.issues
      .filter((i) => i.code === "LOW_CONFIDENCE")
      .map((i) => i.field)
      .sort(),
  ).toEqual(["buyer.type", "lines.1.qty"])
  expect(v.issues.some((i) => i.code === "TOTAL_MISMATCH")).toBe(false)
  expect((await post(r.id, { ...fix, revision: 1 })).status).toBe(409)
  expect((await post(r.id, { ...fix, revision: 2 })).status).toBe(409)
  expect(
    (await receipt(new Request("http://localhost"), ctx((await fresh(1)).id)))
      .status,
  ).toBe(404)
})
it("confirms buyer type and quantity separately; changing a confirmed quantity invalidates the confirmation", async () => {
  const r = await fresh()
  expect(
    (
      await post(r.id, {
        action: "confirm",
        revision: 1,
        field: "buyer.type",
        value: "unknown",
      })
    ).status,
  ).toBe(422)
  expect(
    (
      await post(r.id, {
        action: "confirm",
        revision: 1,
        field: "lines.1.qty",
        value: -1,
      })
    ).status,
  ).toBe(422)
  expect(
    (
      await post(r.id, {
        action: "confirm",
        revision: 1,
        field: "lines.1.qty",
        value: 2,
      })
    ).ok,
  ).toBe(true)
  expect(
    (
      await post(r.id, {
        action: "confirm",
        revision: 2,
        field: "buyer.type",
        value: "individual",
      })
    ).ok,
  ).toBe(true)
  const saved = get(r.id)
  expect(saved.confirmed).toEqual({
    "buyer.type": "individual",
    "lines.1.qty": 2,
  })
  expect(saved.draft.totals.total).toBe(26500)
  expect(
    (
      await post(r.id, {
        action: "edit",
        revision: 3,
        field: "lines.1.qty",
        value: 3,
      })
    ).ok,
  ).toBe(true)
  expect(get(r.id).confirmed["lines.1.qty"]).toBeUndefined()
  const corrected = DraftRecord.parse(
    await (await post(r.id, { ...fix, revision: 4 })).json(),
  )
  expect(corrected.draft.totals.total).toBe(31500)
  expect(corrected.capture?.total).toBe(26500)
})
it("rejects locked invoices and unsupported paths; retains another seller's newer revision", async () => {
  const r = await fresh(1)
  expect(
    (
      await post(r.id, {
        action: "edit",
        field: "status",
        value: "valid",
        revision: 1,
      })
    ).status,
  ).toBe(400)
  expect(
    (
      await post(r.id, {
        action: "edit",
        field: "lines.99.qty",
        value: 1,
        revision: 1,
      })
    ).status,
  ).toBe(422)
  withStore((s) => s.submit(r.id, 1))
  expect(
    (
      await post(r.id, {
        action: "edit",
        field: "buyer.name",
        value: "Edited",
        revision: 2,
      })
    ).status,
  ).toBe(409)
  const other = await fresh()
  withStore((s) =>
    s.update(other.id, {
      revision: 1,
      draft: {
        ...other.draft,
        buyer: { ...other.draft.buyer, name: "Changed in second tab" },
      },
      confirmed: {},
    }),
  )
  expect((await post(other.id, { ...fix, revision: 1 })).status).toBe(409)
  expect(get(other.id).draft.buyer.name).toBe("Changed in second tab")
  expect(get(other.id).draft.totals.total).toBe(26500)
})
