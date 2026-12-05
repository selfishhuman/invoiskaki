import { describe, expect, it } from "vitest"
import { counts, searchLedger } from "@/lib/ledger"
import type { Summary } from "@/lib/schemas"
const row: Summary = {
  id: "12345678-1234-4123-8123-123456789012",
  invoiceNo: "INV-2026-0041",
  revision: 1,
  status: "draft",
  route: "individual",
  createdAt: "2026-12-04T16:00:00Z",
  updatedAt: "2026-12-05T18:00:00Z",
  buyerType: "business",
  buyerName: "Ahmad Catering",
  needsAction: true,
  total: 1240000,
  reason: "MISSING_BUYER_TIN",
}
describe("B1 ledger", () => {
  it("searches names, references and exact ringgit values", () => {
    for (const q of [
      " ahmad ",
      "0041",
      "INV-2026-0041",
      "RM 12,400.00",
      "12400",
      "12400.0",
    ])
      expect(searchLedger([row], q, "all")).toEqual([row])
    for (const q of ["12.40", "1240000", "12400.01", "12,4,00", "12400.001"])
      expect(searchLedger([row], q, "all")).toEqual([])
  })
  it("applies a status filter together with the search and includes mock rejections in action", () => {
    const valid: Summary = { ...row, status: "valid", needsAction: false },
      rejected: Summary = { ...row, status: "invalid" }
    expect(searchLedger([row, valid, rejected], "Ahmad", "action")).toEqual([
      row,
      rejected,
    ])
    expect(searchLedger([row, valid, rejected], "RM12400", "valid")).toEqual([
      valid,
    ])
    expect(searchLedger([row, valid, rejected], "Ahmad", "draft")).toEqual([
      row,
    ])
  })
  it("counts creation dates across Kuala Lumpur midnight and counts outstanding work across days", () => {
    const before = { ...row, createdAt: "2026-12-04T15:59:59Z" }
    expect(counts([row, before], new Date("2026-12-05T15:59:59Z"))).toEqual({
      today: 1,
      action: 2,
    })
  })
})
