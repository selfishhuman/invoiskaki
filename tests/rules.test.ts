import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { fixtures } from "@/lib/fixtures"
import { assess, applyFix, validate } from "@/lib/rules"
import { OrderDraft, SellerProfile, Validation } from "@/lib/schemas"
import { enrich } from "@/lib/enrich"
import { stateCodeFor, unitCodeFor } from "@/lib/codes"
import { POST } from "@/app/api/validate/route"
import { POST as submit } from "@/app/api/drafts/[id]/submit/route"

const now = new Date("2026-12-05T02:30:00Z")
const seller = SellerProfile.parse({
  name: "Test",
  tin: "C20000000010",
  brn: "202301000001",
  msic: "56210",
  msicDescription: "Demo",
  sstRegistered: false,
  address: {
    line1: "Demo",
    city: "Demo",
    postcode: "40000",
    state: "10",
    country: "MYS",
  },
  phone: "000",
  regime: "full",
})
let samples: Awaited<ReturnType<typeof fixtures>>
beforeAll(async () => {
  samples = await fixtures()
})
afterEach(() => vi.useRealTimers())
const draft = (n: number): OrderDraft => ({
  ...structuredClone(samples[n - 1].draft),
  issueDate: now.toISOString(),
})
const check = (d: OrderDraft, s = seller) => assess(d, s, now)
describe("A2 · fixture results at a fixed issue time", () => {
  for (const n of [1, 2, 3, 4, 5, 6])
    it("snapshot of fixture " + n, () => {
      expect(check(draft(n))).toMatchSnapshot()
    })
  it("F4/F5 · wedding flips with the regime, independently of the corporate case", () => {
    expect(check(draft(3))).toMatchObject({
      route: "individual",
      ready: false,
      requestFields: [],
    })
    expect(check(draft(3), { ...seller, regime: "relaxation" })).toMatchObject({
      route: "consolidation",
      ready: false,
      issues: [{ code: "CONSOLIDATION_ALLOWED" }],
    })
    expect(check(draft(6)).requestFields).toEqual(["buyer.tin"])
    expect(check(draft(2)).requestFields).toEqual(["buyer.tin", "buyer.brn"])
    expect(check(draft(1)).ready).toBe(true)
  })
  it("F5 · exactly RM10,000 is eligible; one sen over requires identity", () => {
    const d = draft(3)
    d.lines = [{ ...d.lines[0], qty: 1, unitPrice: 1_000_000 }]
    for (const [total, route] of [
      [1_000_000, "consolidation"],
      [1_000_001, "individual"],
    ] as const) {
      d.lines[0].unitPrice = total
      d.totals.total = d.totals.subtotal = total
      expect(check(d)).toMatchObject({ route, ready: false })
    }
  })
  it("F5 · explicit activity and buyer requests are independent of free text", () => {
    const d = draft(5)
    d.lines[0].description = "motor vehicle"
    expect(check(d).route).toBe("consolidation")
    d.restrictedActivity = true
    expect(check(d).issues.map((i) => i.code)).toContain(
      "INDIVIDUAL_ONLY_ACTIVITY",
    )
    expect(check(d, { ...seller, regime: "relaxation" }).route).toBe(
      "consolidation",
    )
    d.individualRequested = true
    expect(check(d, { ...seller, regime: "relaxation" })).toMatchObject({
      route: "individual",
      ready: false,
    })
  })
  it("F7 · offer general TIN only for an eligible individual, preserve ID and source draft", () => {
    const d = draft(3)
    d.buyer.idNo = "900101100001"
    const issue = check(d).issues.find((i) => i.code === "USE_GENERAL_TIN")!
    expect(check(d).ready).toBe(false)
    const fixed = applyFix(d, seller, now, issue)
    expect(fixed.buyer).toMatchObject({
      idNo: d.buyer.idNo,
      tin: "EI00000000010",
    })
    expect(check(fixed).ready).toBe(true)
    expect(d.buyer.tin).toBeUndefined()
    const b = draft(1)
    b.buyer.tin = "EI00000000010"
    expect(check(b)).toMatchObject({
      ready: false,
      requestFields: ["buyer.tin"],
    })
    delete fixed.buyer.idNo
    expect(check(fixed).ready).toBe(false)
  })
  it("business demo · reject invalid identifiers and keep missing address a warning", () => {
    const d = draft(2)
    d.buyer.brn = "bad"
    d.buyer.tin = "bad"
    expect(check(d).requestFields).toEqual(["buyer.tin", "buyer.brn"])
    d.buyer.tin = "C20000000010"
    d.buyer.brn = "202301000001"
    expect(check(d)).toMatchObject({
      ready: true,
      issues: [{ severity: "warning", field: "buyer.address" }],
    })
  })
  it("confidence policy · strict threshold, value-bound checks and unknown type", () => {
    const d = draft(1)
    d.confidence = { "buyer.name": 0.7 }
    expect(check(d).ready).toBe(true)
    d.confidence["buyer.name"] = 0.69
    expect(check(d).ready).toBe(false)
    const confirmed = { "buyer.name": d.buyer.name! }
    expect(assess(d, seller, now, confirmed).ready).toBe(true)
    d.buyer.name = "Edited"
    expect(assess(d, seller, now, confirmed).ready).toBe(false)
    d.buyer.type = "unknown"
    expect(check(d)).toMatchObject({
      ready: false,
      route: "undecided",
      requestFields: [],
    })
  })
  it("demo sums · preserve RM265 until a current fix is chosen; never trust supplied patches", () => {
    const d = draft(4)
    const i = check(d).issues.find((x) => x.code === "TOTAL_MISMATCH")!
    expect(d.totals.total).toBe(26500)
    const altered = {
      ...i,
      fix: { label: "Invalid", set: [{ path: "totals.total", value: 0 }] },
    }
    const next = applyFix(d, seller, now, altered)
    expect(next.totals).toEqual({
      currency: "MYR",
      subtotal: 25500,
      total: 25500,
      tax: 0,
    })
    expect(() => applyFix(next, seller, now, i)).toThrow()
    expect(d.totals.total).toBe(26500)
  })
  it("F11 · exact 72 hours is accepted, future and older issue dates block", () => {
    const d = draft(1)
    for (const [delta, ready] of [
      [72 * 3600000, true],
      [72 * 3600000 + 1, false],
      [-1, false],
    ] as const) {
      d.issueDate = new Date(+now - delta).toISOString()
      expect(check(d).ready).toBe(ready)
    }
  })
  it("F8/F9 · invalid codes and non-SST tax charges block", () => {
    const d = draft(1)
    d.lines[0].classification = "999"
    d.lines[0].taxType = "XX"
    d.totals.tax = 10
    d.buyer.address!.state = "00"
    expect(
      check(d).issues.filter((i) => i.code === "INVALID_CODE"),
    ).toHaveLength(3)
    expect(
      check(d).issues.filter((i) => i.code === "TAX_TYPE_MISMATCH"),
    ).toHaveLength(2)
    expect(check(d).ready).toBe(false)
  })
  it("F8/F9 · default missing codes only; preserve stated money", () => {
    const d = draft(4)
    delete d.lines[0].taxType
    delete d.lines[0].classification
    d.lines[1].classification = "XYZ"
    const e = enrich({ draft: d, derivedFields: [] }, seller)
    expect(e.draft.lines[0]).toMatchObject({
      classification: "022",
      taxType: "06",
    })
    expect(e.derivedFields).toEqual([
      "lines.0.classification",
      "lines.0.taxType",
    ])
    expect(e.draft.totals).toEqual(d.totals)
    expect(e.draft.lines[1].classification).toBe("XYZ")
    expect(
      enrich(
        { draft: d, derivedFields: [] },
        { ...seller, sstRegistered: true },
      ).draft.lines[0].taxType,
    ).toBeUndefined()
    expect(stateCodeFor("Selangor")).toBe("10")
    expect(unitCodeFor("kilogram")).toBe("KGM")
    expect(unitCodeFor("pax")).toBe("C62")
  })
  it("demo completeness · missing money, negative net or unsafe sums cannot pass", () => {
    const d = draft(1)
    delete d.totals.tax
    expect(check(d).ready).toBe(false)
    d.totals.tax = 0
    d.lines[0].discount = 9999999
    expect(check(d).ready).toBe(false)
    delete d.lines[0].discount
    d.lines[0].unitPrice = Number.MAX_SAFE_INTEGER
    expect(check(d).issues.map((i) => i.code)).toContain("TOTAL_MISMATCH")
  })
  it("API · returns deterministic results without mutating state; submission stays closed", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(now)
    const d = draft(6)
    const req = (data: unknown) =>
      new Request("http://localhost/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
    const r = await POST(req({ draft: d, seller }))
    expect(r.status).toBe(200)
    const v = Validation.parse(await r.json())
    expect(v).toEqual(check(d))
    expect(v.issues).toEqual(validate(d, seller, now))
    expect((await POST(req({ draft: d, seller, ready: true }))).status).toBe(
      400,
    )
    expect(submit().status).toBe(503)
  })
})
