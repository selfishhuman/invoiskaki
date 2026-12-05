import { AppError } from "./errors"
import { enrich } from "./enrich"
import { lineSen } from "./money"
import {
  type DraftRecord,
  type ReviewAction,
  type SellerProfile,
} from "./schemas"

export function afterRemoval(field: string, index: number) {
  const m = /^lines\.(\d+)\.(.+)$/.exec(field)
  if (!m || Number(m[1]) < index) return field
  return Number(m[1]) === index
    ? undefined
    : "lines." + (Number(m[1]) - 1) + "." + m[2]
}
function shiftFields<T>(
  map: Record<string, T>,
  index: number,
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(map).flatMap(([field, value]) => {
      const to = afterRemoval(field, index)
      return to === undefined ? [] : [[to, value]]
    }),
  )
}
export function lineChange(
  record: DraftRecord,
  action: Extract<
    ReturnType<typeof ReviewAction.parse>,
    { action: "addLine" | "removeLine" }
  >,
  seller: SellerProfile,
) {
  const draft = structuredClone(record.draft)
  if (action.action === "removeLine") {
    if (action.index >= draft.lines.length)
      throw new AppError(422, "REVIEW_VALUE", "Choose an existing item.")
    draft.lines.splice(action.index, 1)
    draft.confidence = shiftFields(draft.confidence, action.index)
    return {
      draft,
      confirmed: shiftFields(record.confirmed, action.index),
      calculated: [],
    }
  }
  const i = draft.lines.length,
    item = action.item
  if (i >= 1000)
    throw new AppError(
      422,
      "REVIEW_VALUE",
      "This invoice already has 1,000 items.",
    )
  if (item.qty !== undefined && item.unitPrice !== undefined) {
    try {
      lineSen(item.qty, item.unitPrice, item.discount)
    } catch {
      throw new AppError(
        422,
        "REVIEW_VALUE",
        "Check the price, quantity and discount.",
      )
    }
  }
  // Apply the same visible demo defaults as capture, only to the newly supplied row.
  const added = enrich(
    { draft: { ...draft, lines: [item] }, derivedFields: [] },
    seller,
  )
  draft.lines.push(added.draft.lines[0])
  return {
    draft,
    confirmed: record.confirmed,
    calculated: added.derivedFields.map((f) =>
      f.replace(/^lines\.0\./, "lines." + i + "."),
    ),
  }
}
