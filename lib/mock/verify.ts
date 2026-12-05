import { z } from "zod"
import { classificationCodes, stateCodes } from "../codes"
import { lineSen, toSen } from "../money"
import { namespaces, sha } from "./ubl"
export const MAX_BODY = 5_000_000,
  MAX_DOC = 300_000
const text = z.string().min(1).max(500)
export const Envelope = z.strictObject({
  documents: z
    .array(
      z.strictObject({
        format: text,
        codeNumber: text,
        documentHash: z.string(),
        document: z.string(),
      }),
    )
    .min(1)
    .max(100),
})
const one = <T extends z.ZodType>(s: T) => z.tuple([s])
const val = <T extends z.ZodType>(s: T) => one(z.object({ _: s }))
const code = (s: string) => val(z.literal(s))
const money = one(
  z.object({ _: z.number().nonnegative(), currencyID: z.literal("MYR") }),
)
const category = one(
  z.object({ ID: code("06"), TaxScheme: one(z.object({ ID: code("OTH") })) }),
)
const tax = one(
  z.object({
    TaxAmount: money,
    TaxSubtotal: one(
      z.object({
        TaxAmount: money,
        TaxableAmount: money,
        TaxCategory: category,
      }),
    ),
  }),
)
const address = one(
  z.object({
    CityName: val(text),
    PostalZone: val(z.string().regex(/^\d{5}$/)),
    CountrySubentityCode: val(z.string().refine((v) => stateCodes.has(v))),
    AddressLine: z.array(z.object({ Line: val(text) })).min(1),
    Country: one(z.object({ IdentificationCode: code("MYS") })),
  }),
)
const party = one(
  z.object({
    Party: one(
      z.object({
        PartyIdentification: z
          .array(
            z.object({
              ID: one(
                z.object({
                  _: text,
                  schemeID: z.enum(["TIN", "BRN", "NRIC", "SST"]),
                }),
              ),
            }),
          )
          .min(1),
        PartyLegalEntity: one(z.object({ RegistrationName: val(text) })),
        PostalAddress: address.optional(),
        IndustryClassificationCode: one(
          z.object({ _: z.string().regex(/^\d{5}$/), name: text }),
        ).optional(),
      }),
    ),
  }),
)
const line = z.object({
  ID: val(text),
  InvoicedQuantity: one(z.object({ _: z.number().positive(), unitCode: text })),
  LineExtensionAmount: money,
  AllowanceCharge: one(
    z.object({ ChargeIndicator: val(z.literal(false)), Amount: money }),
  ).optional(),
  Price: one(z.object({ PriceAmount: money })),
  TaxTotal: tax,
  Item: one(
    z.object({
      Description: val(text),
      CommodityClassification: one(
        z.object({
          ItemClassificationCode: one(
            z.object({
              _: z.string().refine((v) => classificationCodes.has(v)),
              listID: z.literal("CLASS"),
            }),
          ),
        }),
      ),
    }),
  ),
})
const document = z.strictObject({
  _D: z.literal(namespaces._D),
  _A: z.literal(namespaces._A),
  _B: z.literal(namespaces._B),
  Invoice: one(
    z.strictObject({
      ID: val(text),
      IssueDate: val(z.iso.date()),
      IssueTime: val(z.string().regex(/^\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/)),
      InvoiceTypeCode: one(
        z.object({ _: z.literal("01"), listVersionID: z.literal("1.0") }),
      ),
      DocumentCurrencyCode: code("MYR"),
      AccountingSupplierParty: party,
      AccountingCustomerParty: party,
      LegalMonetaryTotal: one(
        z.object({
          LineExtensionAmount: money,
          TaxExclusiveAmount: money,
          TaxInclusiveAmount: money,
          PayableAmount: money,
        }),
      ),
      TaxTotal: tax,
      InvoiceLine: z.array(line).min(1).max(1000),
    }),
  ),
})
type Exam = { rejected: string } | { result: string | null }
export function examine(
  entry: z.infer<typeof Envelope>["documents"][number],
  now: Date,
  consolidated = false,
): Exam {
  if (entry.format !== "JSON") return { rejected: "UNSUPPORTED_FORMAT" }
  if (entry.document.length > 4 * Math.ceil(MAX_DOC / 3))
    return { rejected: "DOCUMENT_TOO_LARGE" }
  const bytes = Buffer.from(entry.document, "base64")
  if (bytes.length > MAX_DOC) return { rejected: "DOCUMENT_TOO_LARGE" }
  if (
    !bytes.length ||
    bytes.toString("base64") !== entry.document ||
    sha(bytes) !== entry.documentHash
  )
    return { rejected: "DOCUMENT_INTEGRITY" }
  try {
    const parsed = document.safeParse(
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
    )
    if (!parsed.success) return { rejected: "UBL_STRUCTURE" }
    const i = parsed.data.Invoice[0]
    if (i.ID[0]._ !== entry.codeNumber)
      return { rejected: "REFERENCE_MISMATCH" }
    const when = Date.parse(i.IssueDate[0]._ + "T" + i.IssueTime[0]._)
    if (!Number.isFinite(when) || when > +now || +now - when > 72 * 3600000)
      return { result: "ISSUE_TIME" }
    for (const [isSupplier, p] of [
      [true, i.AccountingSupplierParty[0].Party[0]],
      [false, i.AccountingCustomerParty[0].Party[0]],
    ] as const) {
      const ids = new Map(
        p.PartyIdentification.map((x) => [x.ID[0].schemeID, x.ID[0]._]),
      )
      const tin = ids.get("TIN"),
        brn = ids.get("BRN"),
        nric = ids.get("NRIC")
      if (
        ids.size !== p.PartyIdentification.length ||
        !tin ||
        !/^[A-Z]{1,2}\d{6,14}$/.test(tin) ||
        (brn !== undefined && !/^\d{12}$/.test(brn)) ||
        (nric !== undefined && !/^\d{12}$/.test(nric)) ||
        (tin === "EI00000000010" && (!nric || brn || isSupplier) && !(consolidated && !isSupplier && ids.size === 1 && p.PartyLegalEntity[0].RegistrationName[0]._ === "General Public")) ||
        (isSupplier &&
          (!brn || !p.IndustryClassificationCode || !p.PostalAddress))
      )
        return { result: "PARTY_IDENTITY" }
    }
    const sen = (m: z.infer<typeof money>) => toSen(String(m[0]._))
    const taxOK = (t: z.infer<typeof tax>, net: bigint) =>
      sen(t[0].TaxAmount) === 0 &&
      sen(t[0].TaxSubtotal[0].TaxAmount) === 0 &&
      BigInt(sen(t[0].TaxSubtotal[0].TaxableAmount)) === net
    let sum = 0n
    for (const l of i.InvoiceLine) {
      const net = BigInt(
        lineSen(
          l.InvoicedQuantity[0]._,
          sen(l.Price[0].PriceAmount),
          l.AllowanceCharge ? sen(l.AllowanceCharge[0].Amount) : 0,
        ),
      )
      if (net !== BigInt(sen(l.LineExtensionAmount)) || !taxOK(l.TaxTotal, net))
        return { result: "LINE_TOTAL" }
      sum += net
    }
    if (
      !taxOK(i.TaxTotal, sum) ||
      Object.values(i.LegalMonetaryTotal[0]).some((x) => BigInt(sen(x)) !== sum)
    )
      return { result: "INVOICE_TOTAL" }
    return { result: null }
  } catch {
    return { rejected: "INVALID_DOCUMENT" }
  }
}
