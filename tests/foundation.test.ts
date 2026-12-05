import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { randomUUID } from "node:crypto"
import { fixtures } from "@/lib/fixtures"
import { withStore } from "@/lib/store"
import {
  CompleteOrder,
  CreateDraft,
  DraftRecord,
  Issue,
  OrderDraft,
} from "@/lib/schemas"
import { formatRM, lineSen, toSen } from "@/lib/money"
import { GET as list, POST as create } from "@/app/api/drafts/route"
import { GET as get, PUT as update } from "@/app/api/drafts/[id]/route"
import { GET as catalog } from "@/app/api/fixtures/route"
import { GET as seller, PATCH as patch } from "@/app/api/seller/route"
import { POST as submit } from "@/app/api/drafts/[id]/submit/route"
import { POST as mock } from "@/app/api/v1.0/documentsubmissions/route"

let directory: string
beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "invoiskaki-test-"))
  vi.stubEnv("INVOISKAKI_DATA_DIR", directory)
})
afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(directory, { recursive: true, force: true })
})
const request = (data: unknown, method = "POST") =>
  new Request("http://localhost/api/test", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  })
const context = (id: string) => ({ params: Promise.resolve({ id }) })
async function first() {
  const { draft, derivedFields } = (await fixtures())[0]
  return DraftRecord.parse(
    await (await create(request({ draft, derivedFields }))).json(),
  )
}

describe("A1 · local contract", () => {
  it("round-trips every sample through the routes and new database connections", async () => {
    const samples = await fixtures()
    expect(await (await catalog()).json()).toEqual(samples)
    expect(samples).toHaveLength(6)
    const numbers = new Set<string>()
    for (const { draft, derivedFields } of samples) {
      const response = await create(request({ draft, derivedFields }))
      expect(response.status).toBe(201)
      const record = DraftRecord.parse(await response.json())
      expect(record.draft).toEqual({ ...draft, issueDate: record.createdAt })
      expect(record.derivedFields).toEqual(derivedFields)
      expect(record).toMatchObject({
        revision: 1,
        status: "draft",
        confirmed: {},
      })
      expect(record.invoiceNo).toMatch(/^INV-\d{4}-\d{4}$/)
      numbers.add(record.invoiceNo)
      const read = await get(request({}), context(record.id))
      expect(read.headers.get("cache-control")).toBe("no-store")
      expect(await read.json()).toEqual(record)
    }
    expect(numbers.size).toBe(6)
    const rows = await (await list()).json()
    expect(rows).toHaveLength(6)
    expect(rows[0]).not.toHaveProperty("draft")
  })
  it("uses the Malaysian year and allocates a fresh number even for identical orders", async () => {
    const { draft } = (await fixtures())[0]
    const input = CreateDraft.parse({ draft })
    const now = new Date("2026-12-31T16:01:00Z")
    const make = () => withStore((s) => s.create(input, now))
    expect(make().invoiceNo).toBe("INV-2027-0001")
    expect(make().invoiceNo).toBe("INV-2027-0002")
  })
  it("accepts one competing edit, rejects the stale revision and preserves the winner", async () => {
    const { id, draft, revision } = await first()
    const save = (name: string) =>
      update(
        request(
          {
            revision,
            draft: { ...draft, buyer: { ...draft.buyer, name } },
            confirmed: {},
          },
          "PUT",
        ),
        context(id),
      )
    const responses = await Promise.all([save("First"), save("Second")])
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409])
    const winner = DraftRecord.parse(await responses.find((r) => r.ok)!.json())
    expect(winner.revision).toBe(2)
    expect(winner.draft.issueDate).toBe(draft.issueDate)
    expect(withStore((s) => s.get(id))).toEqual(winner)
    expect(await responses.find((r) => !r.ok)!.json()).toMatchObject({
      error: { code: "STALE_REVISION" },
    })
  })
  it("drops stale confirmations and derived provenance after the value changes", async () => {
    const { draft, derivedFields } = (await fixtures())[4]
    const r = withStore((s) => s.create({ draft, derivedFields }))
    const confirmed = { "totals.total": 60000, "buyer.name": "Zul" }
    const saved = withStore((s) =>
      s.update(r.id, { revision: 1, draft: r.draft, confirmed }),
    )
    expect(saved.confirmed).toEqual(confirmed)
    saved.draft.totals.total = 60100
    const changed = withStore((s) =>
      s.update(r.id, { revision: 2, draft: saved.draft, confirmed }),
    )
    expect(changed.confirmed).toEqual({ "buyer.name": "Zul" })
    expect(changed.derivedFields).toEqual(["totals.subtotal"])
  })
  it("persists seller changes and rejects unsupported properties", async () => {
    const initial = await (await seller()).json()
    expect(initial.regime).toBe("full")
    expect(
      (await patch(request({ regime: "relaxation" }, "PATCH"))).status,
    ).toBe(200)
    expect(await (await seller()).json()).toEqual({
      ...initial,
      regime: "relaxation",
    })
    expect((await patch(request({ ready: true }, "PATCH"))).status).toBe(400)
  })
  it("rejects malformed JSON, client status overrides, unsafe paths and fractional sen", async () => {
    const { draft } = await first()
    expect(
      (
        await create(
          new Request("http://localhost", {
            method: "POST",
            body: "{",
            headers: { "Content-Type": "application/json" },
          }),
        )
      ).status,
    ).toBe(400)
    expect(
      (await create(new Request("http://localhost", { method: "POST" })))
        .status,
    ).toBe(415)
    expect((await create(request({ draft, status: "valid" }))).status).toBe(400)
    expect(
      OrderDraft.safeParse({
        ...draft,
        totals: { currency: "MYR", total: 1.1 },
      }).success,
    ).toBe(false)
    expect(
      Issue.safeParse({
        code: "TOTAL_MISMATCH",
        field: "totals.total",
        severity: "error",
        rule: "demo",
        message: "Check",
        fix: { label: "Fix", set: [{ path: "status", value: "valid" }] },
      }).success,
    ).toBe(false)
    expect((await get(request({}), context("bad-id"))).status).toBe(400)
    expect((await get(request({}), context(randomUUID()))).status).toBe(404)
  })
  it("preserves missing data in editable drafts and rejects incomplete output", async () => {
    const partial = {
      source: "text",
      buyer: { type: "unknown" },
      lines: [{}],
      totals: { currency: "MYR" },
      confidence: {},
      issueDate: new Date().toISOString(),
    }
    expect(OrderDraft.parse(partial)).toEqual(partial)
    expect(CompleteOrder.safeParse(partial).success).toBe(false)
  })
  it("fails closed when non-mock submission is configured and leaves its record untouched", async () => {
    const original = await first()
    vi.stubEnv("SUBMISSION_MODE", "external")
    for (const response of [
      await submit(
        request({ revision: original.revision }),
        context(original.id),
      ),
      await mock(request({ documents: [] })),
    ]) {
      expect(response.status).toBe(503)
      expect(await response.json()).toMatchObject({
        error: { code: "MOCK_ONLY" },
      })
    }
    expect(withStore((s) => s.get(original.id))).toEqual(original)
  })
})

describe("integer sen", () => {
  it("parses and formats without float drift", () => {
    expect(toSen("12.4")).toBe(1240)
    expect(formatRM(1240000)).toBe("RM12,400.00")
    expect(formatRM(5)).toBe("RM0.05")
    expect(() => toSen("1.005")).toThrow()
    expect(() => toSen("999999999999999999")).toThrow()
  })
  it("rounds half a sen up before subtracting the line discount once", () => {
    expect(lineSen(1.005, 100, 10)).toBe(91)
    expect(lineSen(50, 1200)).toBe(60000)
    expect(() => lineSen(1, 100, 101)).toThrow()
  })
})
