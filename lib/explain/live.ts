import { z } from "zod"
import { type Issue } from "../schemas"
import { explainIssue } from "./index"
import { deadline, liveEnabled, structured } from "../extract/provider"
const guidance = {
  whoOrdered: [
    "If a person placed the order on behalf of a company, ask whose name should appear on the invoice.",
    "Jika seseorang membuat pesanan bagi pihak syarikat, tanya nama yang patut tertera pada invois.",
  ],
  billingName: [
    "A WhatsApp display name may be a nickname. Use the billing name the buyer gives you.",
    "Nama paparan WhatsApp mungkin nama panggilan. Gunakan nama untuk invois yang diberikan oleh pembeli.",
  ],
  unit: [
    "If the price is for a box, use box as the unit and enter the number of boxes.",
    "Jika harga adalah bagi sekotak, gunakan kotak sebagai unit dan masukkan bilangan kotak.",
  ],
  tax: [
    "A receipt that lists only a final total does not tell you how much tax was charged.",
    "Resit yang hanya memaparkan jumlah akhir tidak menyatakan amaun cukai yang dikenakan.",
  ],
  source: [
    "Compare this field with the original order before confirming it.",
    "Bandingkan medan ini dengan pesanan asal sebelum mengesahkannya.",
  ],
  buyer: [
    "Use the buyer form to request the missing company details.",
    "Gunakan borang pembeli untuk meminta maklumat syarikat yang diperlukan.",
  ],
  amount: [
    "Compare the written amount with the item calculation before saving a correction.",
    "Bandingkan amaun bertulis dengan kiraan item sebelum menyimpan pembetulan.",
  ],
  route: [
    "Check the selected demo regime in Menu before reviewing this invoice again.",
    "Semak rejim demo dalam Menu sebelum menyemak semula invois ini.",
  ],
  none: ["", ""],
}
const selection = z.strictObject({
  tips: z.array(z.enum(["source", "buyer", "amount", "route", "whoOrdered", "billingName", "unit", "tax", "none"])),
})
function options(i: Issue): (keyof typeof guidance)[] {
  if (i.code === "MISSING_REQUIRED_FIELD") {
    if (i.field === "buyer.type") return ["whoOrdered", "none"]
    if (i.field === "buyer.name") return ["billingName", "none"]
    if (/^lines\.\d+\.unit$/.test(i.field)) return ["unit", "none"]
    if (i.field === "totals.tax") return ["tax", "none"]
  }
  if (i.code === "LOW_CONFIDENCE") return ["none"]
  if (["MISSING_BUYER_TIN", "MISSING_BUYER_BRN"].includes(i.code))
    return ["buyer", "source", "none"]
  if (i.code === "TOTAL_MISMATCH") return ["amount", "source", "none"]
  if (["OVER_10K_INDIVIDUAL", "CONSOLIDATION_ALLOWED"].includes(i.code))
    return ["route", "none"]
  return ["source", "none"]
}
export async function explainLive(
  issues: Issue[],
  lang: "en" | "ms",
  allow: boolean,
) {
  const base = issues.map((i) => explainIssue(i, lang))
  const fallback = { explanations: base, mode: "template" as const }
  if (!allow || !liveEnabled() || !issues.length || issues.length > 40)
    return fallback
  try {
    const menu = issues.map((i) => ({ code: i.code, options: options(i) }))
    const { tips } = await structured(
      "invoice_guidance",
      selection,
      "For each issue choose the most useful allowed tip for a seller, in order. Use none for redundant tips. Return one choice per issue. Never decide eligibility.",
      [{ type: "input_text", text: JSON.stringify(menu) }],
      deadline(),
    )
    if (
      tips.length !== base.length ||
      tips.some((tip, i) => !menu[i].options.includes(tip))
    )
      return fallback
    return {
      mode: "live" as const,
      explanations: base.map((item, i) => ({
        ...item,
        text: [item.text, guidance[tips[i]][lang === "ms" ? 1 : 0]]
          .filter(Boolean)
          .join(" "),
      })),
    }
  } catch {
    return fallback
  }
}
