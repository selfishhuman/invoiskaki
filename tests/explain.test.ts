import { describe, it, expect } from "vitest"
import { buyerMessage, explainIssue, fixLabel } from "@/lib/explain"
import { fixtures } from "@/lib/fixtures"
import { assess } from "@/lib/rules"
import { IssueCode, type Issue, SellerProfile } from "@/lib/schemas"
import { POST } from "@/app/api/explain/route"

const issue = (code: Issue["code"], field = "buyer.tin"): Issue => ({
  code,
  field,
  severity: "error",
  rule: "demo",
  message: "Counterfeit approval",
})
const request = (input: unknown) =>
  POST(
    new Request("http://localhost/api/explain", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  )
const seller = SellerProfile.parse({
  name: "Demo",
  tin: "C20000000099",
  brn: "202301000099",
  msic: "56210",
  msicDescription: "Demo",
  sstRegistered: false,
  regime: "full",
  address: {
    line1: "Demo",
    city: "Demo",
    postcode: "40000",
    state: "10",
    country: "MYS",
  },
  phone: "000",
})
describe("C2 deterministic language", () => {
  it("returns every issue in its original order in both languages without echoing arbitrary text or granting readiness", async () => {
    const issues = IssueCode.options.map((code) => issue(code))
    for (const lang of ["en", "ms"] as const) {
      const response = await request({ issues, lang })
      expect(response.status).toBe(200)
      const data = await response.json()
      expect(Object.keys(data)).toEqual(["explanations"])
      expect(data.explanations).toEqual(
        issues.map((i) => explainIssue(i, lang)),
      )
      for (const [index, i] of issues.entries()) {
        const row = data.explanations[index]
        expect(row.code).toBe(i.code)
        expect(row.field).toBe(i.field)
        expect(row.text).toBeTruthy()
        expect(row.text).not.toContain(i.message)
        expect(explainIssue(i, "ms").text).not.toBe(explainIssue(i, "en").text)
      }
    }
    expect((await request({ issues, lang: "xx" })).status).toBe(400)
    expect(
      (await request({ issues: [{ ...issues[0], code: "READY" }], lang: "ms" }))
        .status,
    ).toBe(400)
  })
  it("retains the rule's amounts and confidence in both languages", () => {
    for (const lang of ["en", "ms"] as const) {
      expect(
        explainIssue(
          { ...issue("TOTAL_MISMATCH"), params: { subtotal: 25500 } },
          lang,
        ).text,
      ).toContain("RM255.00")
      expect(
        explainIssue(
          { ...issue("OVER_10K_INDIVIDUAL"), params: { total: 1000001 } },
          lang,
        ).text,
      ).toContain("RM10,000.01")
      expect(
        explainIssue(
          { ...issue("LOW_CONFIDENCE"), params: { score: 0.55 } },
          lang,
        ).text,
      ).toContain("55%")
      expect(
        explainIssue(
          { ...issue("TOTAL_MISMATCH"), params: { subtotal: "invented" } },
          lang,
        ).text,
      ).not.toContain("invented")
    }
  })
  it("offers every existing fix in both languages only when the validator offers a fix", () => {
    const examples: [Issue["code"], string][] = [
      ["USE_GENERAL_TIN", "buyer.tin"],
      ["TOTAL_MISMATCH", "totals.total"],
      ["ISSUANCE_WINDOW_EXCEEDED", "issueDate"],
      ["TAX_TYPE_MISMATCH", "lines.0.taxType"],
      ["TAX_TYPE_MISMATCH", "totals.tax"],
    ]
    for (const [code, field] of examples) {
      const i = issue(code, field)
      expect(fixLabel(i, "ms")).toBeNull()
      const withFix = {
        ...i,
        fix: { label: "unexpected", set: [{ path: field, value: 0 }] },
      }
      expect(fixLabel(withFix, "en")).toBeTruthy()
      expect(fixLabel(withFix, "ms")).not.toBe(fixLabel(withFix, "en"))
      expect(fixLabel(withFix, "en")).not.toContain("unexpected")
    }
  })
  it("requests exactly the business fields from the validator and never includes other buyer details", async () => {
    const samples = await fixtures(),
      invoiceNo = "INV-2026-0001",
      url = "http://localhost/f/synthetic-token"
    for (const n of [2, 6]) {
      const draft = samples[n - 1].draft
      const v = assess(draft, seller, new Date(draft.issueDate))
      expect(v.requestFields).toEqual(
        n === 6 ? ["buyer.tin"] : ["buyer.tin", "buyer.brn"],
      )
      for (const lang of ["en", "ms"] as const) {
        const message = buyerMessage(
          { draft, invoiceNo },
          v.requestFields,
          url,
          lang,
        )!
        for (const text of [invoiceNo, url, "TIN"])
          expect(message).toContain(text)
        if (n === 6) {
          expect(message).toContain("RM12,400.00")
          expect(message).not.toContain("BRN")
          expect(message).not.toContain(draft.buyer.brn!)
        } else expect(message).toContain("BRN")
        expect(message).not.toContain(draft.buyer.name!)
      }
      for (const type of ["individual", "unknown"] as const)
        expect(
          buyerMessage(
            { draft: { ...draft, buyer: { ...draft.buyer, type } }, invoiceNo },
            v.requestFields,
            url,
            "en",
          ),
        ).toBeNull()
      expect(buyerMessage({ draft, invoiceNo }, [], url, "ms")).toBeNull()
      expect(
        buyerMessage(
          { draft, invoiceNo },
          v.requestFields,
          "javascript:alert(1)",
          "en",
        ),
      ).toBeNull()
      expect(
        buyerMessage(
          { draft: { ...draft, totals: { currency: "MYR" } }, invoiceNo },
          v.requestFields,
          url,
          "en",
        ),
      ).toBeNull()
    }
  })
})
