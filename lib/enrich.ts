import { CreateDraft, SellerProfile } from "./schemas"

// Apply defaults once when creating a draft. Never repair an invalid code or change an amount.
export function enrich(input: CreateDraft, seller: SellerProfile): CreateDraft {
  const result = structuredClone(input)
  result.draft.lines.forEach((line, i) => {
    if (line.classification === undefined) {
      line.classification = "022"
      result.derivedFields.push(`lines.${i}.classification`)
    }
    if (line.taxType === undefined && !seller.sstRegistered) {
      line.taxType = "06"
      result.derivedFields.push(`lines.${i}.taxType`)
    }
  })
  result.derivedFields = [...new Set(result.derivedFields)]
  return result
}
