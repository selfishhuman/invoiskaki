import { isDeepStrictEqual } from "node:util"
import { lineChange } from "./line-change"
import { AppError } from "./errors"
import { assess, applyFix } from "./rules"
import {
  OrderDraft,
  ReviewAction,
  type DraftRecord,
  type SellerProfile,
} from "./schemas"

export function reviewChange(
  record: DraftRecord,
  action: ReturnType<typeof ReviewAction.parse>,
  seller: SellerProfile,
  now: Date,
) {
  if (action.action === "addLine" || action.action === "removeLine")
    return lineChange(record, action, seller)
  const issues = assess(record.draft, seller, now, record.confirmed).issues
  const confirmed = { ...record.confirmed }
  const fail = () =>
    new AppError(422, "REVIEW_VALUE", "Check the selected field and its value.")
  if (action.action === "fix") {
    const issue = issues.find(
      (i) => i.code === action.code && i.field === action.field,
    )
    if (!issue?.fix)
      throw new AppError(
        409,
        "NO_CURRENT_FIX",
        "This correction is no longer available.",
      )
    return {
      draft: applyFix(record.draft, seller, now, issue),
      confirmed,
      calculated:
        issue.code === "TOTAL_MISMATCH" ? issue.fix.set.map((x) => x.path) : [],
    }
  }
  const draft = structuredClone(record.draft)
  if (
    action.action === "confirm" &&
    !issues.some((i) => i.code === "LOW_CONFIDENCE" && i.field === action.field)
  )
    throw new AppError(
      409,
      "NO_CURRENT_CHECK",
      "This field no longer needs confirmation.",
    )
  const parts = action.field.split("."),
    key = parts.pop()!
  let parent: unknown = draft
  for (const part of parts) {
    if (!parent || typeof parent !== "object") throw fail()
    if (!Object.hasOwn(parent, part)) {
      if (parent === draft.buyer && part === "address") draft.buyer.address = {}
      else throw fail()
    }
    parent = Reflect.get(parent, part)
  }
  if (!parent || typeof parent !== "object") throw fail()
  if (
    action.field === "buyer.type" &&
    action.action === "confirm" &&
    action.value === "unknown"
  )
    throw fail()
  if (
    action.action === "confirm" &&
    (action.value === null || action.value === "")
  )
    throw fail()
  if (
    action.field === "buyer.address" &&
    (action.action !== "confirm" ||
      !isDeepStrictEqual(action.value, draft.buyer.address))
  )
    throw fail()
  if (action.value === null) Reflect.deleteProperty(parent, key)
  else Reflect.set(parent, key, action.value)
  const result = OrderDraft.safeParse(draft)
  if (!result.success) throw fail()
  if (action.action === "confirm") confirmed[action.field] = action.value
  return { draft: result.data, confirmed, calculated: [] }
}
