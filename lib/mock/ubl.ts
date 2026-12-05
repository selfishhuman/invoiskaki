import { createHash } from "node:crypto"
import { z } from "zod"
import { Address, SubmissionSnapshot } from "../schemas"
import { AppError } from "../errors"
import { lineSen, toSen } from "../money"
import { unitCodeFor } from "../codes"

export const namespaces = {
  _D: "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2",
  _A: "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2",
  _B: "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2",
}
const v = <T extends string | number | boolean>(value: T) => [{ _: value }]
function amount(sen: number) {
  const n = sen / 100
  if (toSen(String(n)) !== sen)
    throw new AppError(
      409,
      "AMOUNT_PRECISION",
      "Amount cannot be represented exactly.",
    )
  return [{ _: n, currencyID: "MYR" }]
}
function party(p: {
  name: string
  tin?: string
  brn?: string
  idNo?: string
  sstNo?: string
  phone?: string
  email?: string
  msic?: string
  msicDescription?: string
  address?: Partial<z.infer<typeof Address>>
}) {
  const addr = Address.safeParse(p.address)
  return [
    {
      Party: [
        {
          ...(p.msic
            ? {
                IndustryClassificationCode: [
                  { _: p.msic, name: p.msicDescription },
                ],
              }
            : {}),
          PartyIdentification: (
            [
              ["TIN", p.tin],
              ["BRN", p.brn],
              ["NRIC", p.idNo],
              ["SST", p.sstNo],
            ] as const
          )
            .filter(([, n]) => !!n)
            .map(([schemeID, n]) => ({ ID: [{ _: n, schemeID }] })),
          PartyLegalEntity: [{ RegistrationName: v(p.name) }],
          ...(addr.success
            ? {
                PostalAddress: [
                  {
                    CityName: v(addr.data.city),
                    PostalZone: v(addr.data.postcode),
                    CountrySubentityCode: v(addr.data.state),
                    AddressLine: [addr.data.line1, addr.data.line2]
                      .filter((s): s is string => !!s)
                      .map((s) => ({ Line: v(s) })),
                    Country: [
                      {
                        IdentificationCode: [
                          { _: "MYS", listID: "ISO3166-1", listAgencyID: "6" },
                        ],
                      },
                    ],
                  },
                ],
              }
            : {}),
          ...(p.phone || p.email
            ? {
                Contact: [
                  {
                    ...(p.phone ? { Telephone: v(p.phone) } : {}),
                    ...(p.email ? { ElectronicMail: v(p.email) } : {}),
                  },
                ],
              }
            : {}),
        },
      ],
    },
  ]
}
const tax = (net: number) => [
  {
    TaxAmount: amount(0),
    TaxSubtotal: [
      {
        TaxableAmount: amount(net),
        TaxAmount: amount(0),
        TaxCategory: [
          {
            ID: v("06"),
            TaxScheme: [
              {
                ID: [
                  { _: "OTH", schemeID: "UN/ECE 5153", schemeAgencyID: "6" },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
]
export function buildUBL(snapshot: z.infer<typeof SubmissionSnapshot>) {
  const { draft: d, seller, invoiceNo } = SubmissionSnapshot.parse(snapshot)
  if (d.totals.tax !== 0 || d.lines.some((l) => l.taxType !== "06"))
    throw new AppError(
      409,
      "UNSUPPORTED_TAX",
      "This simulator supports tax type 06 and zero tax.",
    )
  return {
    ...namespaces,
    Invoice: [
      {
        ID: v(invoiceNo),
        IssueDate: v(d.issueDate.slice(0, 10)),
        IssueTime: v(d.issueDate.slice(11)),
        InvoiceTypeCode: [{ _: "01", listVersionID: "1.0" }],
        DocumentCurrencyCode: v("MYR"),
        AccountingSupplierParty: party(seller),
        AccountingCustomerParty: party(d.buyer),
        TaxTotal: tax(d.totals.subtotal),
        LegalMonetaryTotal: [
          {
            LineExtensionAmount: amount(d.totals.subtotal),
            TaxExclusiveAmount: amount(d.totals.subtotal),
            TaxInclusiveAmount: amount(d.totals.total),
            PayableAmount: amount(d.totals.total),
          },
        ],
        InvoiceLine: d.lines.map((l, i) => {
          const net = lineSen(l.qty, l.unitPrice, l.discount)
          return {
            ID: v(String(i + 1)),
            InvoicedQuantity: [{ _: l.qty, unitCode: unitCodeFor(l.unit) }],
            LineExtensionAmount: amount(net),
            ...(l.discount !== undefined
              ? {
                  AllowanceCharge: [
                    { ChargeIndicator: v(false), Amount: amount(l.discount) },
                  ],
                }
              : {}),
            TaxTotal: tax(net),
            Item: [
              {
                CommodityClassification: [
                  {
                    ItemClassificationCode: [
                      { _: l.classification, listID: "CLASS" },
                    ],
                  },
                ],
                Description: v(l.description),
              },
            ],
            Price: [{ PriceAmount: amount(l.unitPrice) }],
          }
        }),
      },
    ],
  }
}
export const sha = (bytes: Buffer | string) =>
  createHash("sha256").update(bytes).digest("hex")
export function wrapUBL(
  document: ReturnType<typeof buildUBL>,
  codeNumber: string,
) {
  const bytes = Buffer.from(JSON.stringify(document), "utf8")
  return {
    format: "JSON",
    codeNumber,
    document: bytes.toString("base64"),
    documentHash: sha(bytes),
  }
}
