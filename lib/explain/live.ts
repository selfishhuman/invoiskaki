import { z } from "zod"
import { type Issue } from "../schemas"
import { explainIssue } from "./index"
import { deadline, liveEnabled, structured } from "../extract/provider"
const guidance = {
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
  tips: z.array(z.enum(["source", "buyer", "amount", "route", "none"])),
})
function options(i: Issue): (keyof typeof guidance)[] {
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
