import { formatRM } from "../money"
import type { DraftRecord, Issue, Validation } from "../schemas"

type Lang = "en" | "ms"
type Pair = readonly [string, string]
const pick = (lang: Lang, pair: Pair) => pair[lang === "ms" ? 1 : 0]

function amount(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? formatRM(value)
    : undefined
}

function wording(i: Issue): Pair {
  switch (i.code) {
    case "MISSING_BUYER_TIN":
      return [
        "Ask the company for its TIN.",
        "TIN syarikat diperlukan. Minta TIN daripada pembeli.",
      ]
    case "MISSING_BUYER_BRN":
      return [
        "Ask the company for its registration number (BRN).",
        "Minta nombor pendaftaran syarikat (BRN) daripada pembeli.",
      ]
    case "INVALID_TIN_FORMAT":
      return [
        "Check the TIN format and whether it matches the buyer type.",
        "Semak format TIN dan pastikan ia sepadan dengan jenis pembeli.",
      ]
    case "OVER_10K_INDIVIDUAL": {
      const total = amount(i.params?.total)
      return [
        `The total${total ? " (" + total + ")" : ""} exceeds RM10,000. The full demo regime requires buyer identification.`,
        `Jumlah${total ? " (" + total + ")" : ""} melebihi RM10,000. Rejim penuh demo memerlukan pengenalan pembeli.`,
      ]
    }
    case "INDIVIDUAL_ONLY_ACTIVITY":
      return [
        "The activity marked on this order requires buyer identification.",
        "Aktiviti yang ditandakan pada pesanan ini memerlukan pengenalan pembeli.",
      ]
    case "TOTAL_MISMATCH": {
      const subtotal = amount(i.params?.subtotal)
      return subtotal
        ? [
            `The line amounts add up to ${subtotal} before tax. Check the recorded amounts.`,
            `Jumlah butiran pesanan sebelum cukai ialah ${subtotal}. Semak amaun yang direkodkan.`,
          ]
        : [
            "Check the line discounts and amount limits.",
            "Semak diskaun setiap butiran dan had amaun.",
          ]
    }
    case "ISSUANCE_WINDOW_EXCEEDED":
      return [
        "Check the issue time. It must be within the past 72 hours in this demo.",
        "Semak masa invois. Dalam demo ini, masanya mestilah dalam tempoh 72 jam yang lalu.",
      ]
    case "MISSING_REQUIRED_FIELD":
      if (i.field === "buyer.brn")
        return [
          "Check the 12-digit business registration number.",
          "Semak nombor pendaftaran syarikat yang mengandungi 12 digit.",
        ]
      if (i.field === "buyer.address")
        return [
          "Complete the business billing address.",
          "Lengkapkan alamat pengebilan syarikat.",
        ]
      if (i.field === "buyer.idNo")
        return [
          "Check the buyer identification for this individual invoice. The demo ID has 12 digits.",
          "Semak pengenalan pembeli untuk invois individu ini. Nombor pengenalan demo mempunyai 12 digit.",
        ]
      return [
        "Complete or check the indicated field.",
        "Lengkapkan atau semak medan yang ditunjukkan.",
      ]
    case "LOW_CONFIDENCE": {
      const s = i.params?.score
      const pct =
        typeof s === "number" && s >= 0 && s <= 1
          ? " (" + Number((s * 100).toFixed(6)) + "%)"
          : ""
      return [
        `Check the captured value${pct} against the source and confirm it.`,
        `Semak nilai yang dibaca${pct} dengan sumber asal dan sahkannya.`,
      ]
    }
    case "USE_GENERAL_TIN":
      return [
        "Confirm use of the general TIN with the buyer’s ID.",
        "Sahkan penggunaan TIN am bersama nombor pengenalan pembeli.",
      ]
    case "CONSOLIDATION_ALLOWED":
      return [
        "This order is eligible for consolidation in the demo.",
        "Pesanan ini layak untuk penyatuan dalam demo.",
      ]
    case "TAX_TYPE_MISMATCH":
      return i.field === "totals.tax"
        ? [
            "The demo seller is not SST-registered. Check the nonzero tax amount.",
            "Penjual demo tidak berdaftar SST. Semak amaun cukai yang bukan sifar.",
          ]
        : [
            "The demo seller uses tax type 06.",
            "Penjual demo menggunakan jenis cukai 06.",
          ]
    case "INVALID_CODE":
      return i.field.endsWith(".state")
        ? ["Choose a listed state code.", "Pilih kod negeri daripada senarai."]
        : i.field.endsWith(".classification")
          ? [
              "Choose a listed classification code.",
              "Pilih kod pengelasan daripada senarai.",
            ]
          : ["Choose a listed tax type.", "Pilih jenis cukai daripada senarai."]
  }
}

export function explainIssue(issue: Issue, lang: Lang) {
  return {
    code: issue.code,
    field: issue.field,
    text: pick(lang, wording(issue)),
  }
}

export function fixLabel(issue: Issue, lang: Lang) {
  if (!issue.fix) return null
  switch (issue.code) {
    case "USE_GENERAL_TIN":
      return pick(lang, ["Use general TIN", "Gunakan TIN am"])
    case "TOTAL_MISMATCH":
      return pick(lang, ["Use calculated amounts", "Gunakan amaun yang dikira"])
    case "ISSUANCE_WINDOW_EXCEEDED":
      return pick(lang, ["Use current time", "Gunakan masa semasa"])
    case "TAX_TYPE_MISMATCH":
      return pick(
        lang,
        issue.field === "totals.tax"
          ? ["Set tax to zero", "Tetapkan cukai kepada sifar"]
          : ["Use tax type 06", "Gunakan jenis cukai 06"],
      )
    default:
      return null
  }
}

// D1 supplies a freshly assessed field list and its own newly issued form URL.
// Return copy only. Creating a request and sharing it are separate seller actions.
export function buyerMessage(
  record: Pick<DraftRecord, "draft" | "invoiceNo">,
  fields: Validation["requestFields"],
  formUrl: string,
  lang: Lang,
) {
  const total = amount(record.draft.totals.total)
  let url: URL
  try {
    url = new URL(formUrl)
  } catch {
    return null
  }
  if (
    record.draft.buyer.type !== "business" ||
    !total ||
    !/^INV-\d{4}-\d{4,}$/.test(record.invoiceNo) ||
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/f\/[A-Za-z0-9_-]+$/.test(url.pathname) ||
    url.href !== formUrl ||
    !fields.length ||
    fields.some((f) => f !== "buyer.tin" && f !== "buyer.brn")
  )
    return null
  const names = [...new Set(fields)].map((field) =>
    field === "buyer.tin"
      ? "TIN"
      : pick(lang, [
          "business registration number (BRN)",
          "nombor pendaftaran syarikat (BRN)",
        ]),
  )
  const what = names.join(pick(lang, [" and ", " dan "]))
  return pick(lang, [
    `For ${record.invoiceNo} (${total}), please provide your company’s ${what} using this form. ${formUrl}`,
    `Untuk ${record.invoiceNo} (${total}), sila isi ${what} syarikat melalui borang ini. ${formUrl}`,
  ])
}
