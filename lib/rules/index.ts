import { isDeepStrictEqual } from "node:util"
import {
  Address,
  CompleteOrder,
  Field,
  OrderDraft,
  type SellerProfile,
  type DraftRecord,
  type Issue,
  type Validation,
} from "../schemas"
import { classificationCodes, stateCodes, taxCodes } from "../codes"
import { lineSen, formatRM } from "../money"

type Confirmed = DraftRecord["confirmed"]
type Rule = (
  d: OrderDraft,
  s: SellerProfile,
  now: Date,
  confirmed: Confirmed,
) => Issue[]
const general = "EI00000000010"
const source = {
  business: "Demo assumption · business identifiers and address",
  identity:
    "Demo F7 · ID-only individual; identifier format pending verification",
  routing: "Demo F4/F5 · SG §16.2, §3.6.2 and §3.7.2",
  required: "Demo contract · complete individual invoice",
  totals: "Demo contract · integer sen and line discounts",
  time: "Demo F11 · 72-hour issuance window",
  codes: "Demo F8/F9 · supplied SDK code tables",
  confidence: "Demo contract · human check below 0.70",
}

function issue(
  code: Issue["code"],
  field: string,
  rule: string,
  message: string,
  severity: Issue["severity"] = "error",
  extra: Partial<Pick<Issue, "params" | "fix">> = {},
): Issue {
  return { code, field, rule, message, severity, ...extra }
}
function read(root: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (o, k) =>
        o && typeof o === "object" && Object.hasOwn(o, k)
          ? Reflect.get(o, k)
          : undefined,
      root,
    )
}
// TODO(lead) demo patterns only. These checks do not verify identity with LHDN.
const tinOK = (v?: string) => !!v && /^[A-Z]{1,2}\d{6,14}$/.test(v)
const idOK = (v?: string) => !!v && /^\d{12}$/.test(v)
const hasOwnTin = (d: OrderDraft) =>
  tinOK(d.buyer.tin) && d.buyer.tin !== general
export function routeFor(d: OrderDraft, s: SellerProfile): Validation["route"] {
  if (d.buyer.type === "unknown") return "undecided"
  if (
    d.buyer.type === "business" ||
    d.individualRequested ||
    hasOwnTin(d) ||
    idOK(d.buyer.idNo)
  )
    return "individual"
  if (d.totals.total === undefined) return "undecided"
  if (
    s.regime === "full" &&
    (d.totals.total > 1_000_000 || d.restrictedActivity)
  )
    return "individual"
  return "consolidation"
}
const identity: Rule = (d, s) => {
  const b = d.buyer,
    out: Issue[] = []
  if (b.type === "business") {
    if (!b.tin)
      out.push(
        issue(
          "MISSING_BUYER_TIN",
          "buyer.tin",
          source.business,
          "Ask the company for its TIN.",
        ),
      )
    if (!b.brn)
      out.push(
        issue(
          "MISSING_BUYER_BRN",
          "buyer.brn",
          source.business,
          "Ask the company for its registration number.",
        ),
      )
    else if (!/^\d{12}$/.test(b.brn))
      out.push(
        issue(
          "MISSING_REQUIRED_FIELD",
          "buyer.brn",
          source.business,
          "Check the 12-digit registration number used in this demo.",
        ),
      )
    if (!Address.safeParse(b.address).success)
      out.push(
        issue(
          "MISSING_REQUIRED_FIELD",
          "buyer.address",
          source.business,
          "Check the incomplete business billing address.",
          "warning",
        ),
      )
  }
  if (
    b.tin &&
    (!tinOK(b.tin) ||
      (b.tin === general && (b.type !== "individual" || !idOK(b.idNo))))
  )
    out.push(
      issue(
        "INVALID_TIN_FORMAT",
        "buyer.tin",
        source.identity,
        "Check the buyer TIN and its identity type.",
      ),
    )
  if (b.type !== "individual") return out
  if (b.idNo && !idOK(b.idNo))
    out.push(
      issue(
        "MISSING_REQUIRED_FIELD",
        "buyer.idNo",
        source.identity,
        "Check the 12-digit demo ID.",
      ),
    )
  const identityAvailable = hasOwnTin(d) || idOK(b.idNo)
  if (!b.tin && idOK(b.idNo))
    out.push(
      issue(
        "USE_GENERAL_TIN",
        "buyer.tin",
        source.identity,
        "Confirm use of the general TIN with this ID.",
        "info",
        {
          fix: {
            label: "Use general TIN",
            set: [{ path: "buyer.tin", value: general }],
          },
        },
      ),
    )
  if (!identityAvailable) {
    if (s.regime === "full" && (d.totals.total ?? 0) > 1_000_000)
      out.push(
        issue(
          "OVER_10K_INDIVIDUAL",
          "buyer.idNo",
          source.routing,
          "An individual invoice needs buyer identification for this amount.",
          "error",
          { params: { total: d.totals.total! } },
        ),
      )
    if (s.regime === "full" && d.restrictedActivity)
      out.push(
        issue(
          "INDIVIDUAL_ONLY_ACTIVITY",
          "buyer.idNo",
          source.routing,
          "The marked activity needs individual buyer identification.",
        ),
      )
    if (d.individualRequested)
      out.push(
        issue(
          "MISSING_REQUIRED_FIELD",
          "buyer.idNo",
          source.routing,
          "Supply identification for the requested individual invoice.",
        ),
      )
    if (routeFor(d, s) === "consolidation")
      out.push(
        issue(
          "CONSOLIDATION_ALLOWED",
          "buyer.type",
          source.routing,
          "This order is eligible for the demo consolidation route.",
          "info",
        ),
      )
  }
  return out
}
const required: Rule = (d) => {
  const result = CompleteOrder.safeParse(d)
  if (result.success) return []
  return result.error.issues.map((e) =>
    issue(
      "MISSING_REQUIRED_FIELD",
      e.path.join("."),
      source.required,
      "Complete or check " + e.path.join(".") + ".",
    ),
  )
}
const codes: Rule = (d, s) => {
  const out: Issue[] = []
  for (const [path, value] of [
    ["buyer.address.state", d.buyer.address?.state],
    ["seller.address.state", s.address.state],
  ] as const) {
    if (value && !stateCodes.has(value))
      out.push(
        issue(
          "INVALID_CODE",
          path,
          source.codes,
          "Choose a listed state code.",
        ),
      )
  }
  d.lines.forEach((l, i) => {
    if (l.classification && !classificationCodes.has(l.classification))
      out.push(
        issue(
          "INVALID_CODE",
          `lines.${i}.classification`,
          source.codes,
          "Choose a listed classification code.",
        ),
      )
    if (l.taxType && !taxCodes.has(l.taxType))
      out.push(
        issue(
          "INVALID_CODE",
          `lines.${i}.taxType`,
          source.codes,
          "Choose a listed tax type.",
        ),
      )
    if (!s.sstRegistered && l.taxType && l.taxType !== "06")
      out.push(
        issue(
          "TAX_TYPE_MISMATCH",
          `lines.${i}.taxType`,
          source.codes,
          "The demo seller uses tax type 06.",
          "error",
          {
            fix: {
              label: "Use type 06",
              set: [{ path: `lines.${i}.taxType`, value: "06" }],
            },
          },
        ),
      )
  })
  if (!s.sstRegistered && (d.totals.tax ?? 0) > 0)
    out.push(
      issue(
        "TAX_TYPE_MISMATCH",
        "totals.tax",
        source.codes,
        "The non-SST demo seller has a nonzero tax amount.",
        "error",
        {
          fix: {
            label: "Set tax to zero",
            set: [{ path: "totals.tax", value: 0 }],
          },
        },
      ),
    )
  return out
}
const totals: Rule = (d) => {
  if (
    !d.lines.length ||
    d.lines.some((l) => l.qty === undefined || l.unitPrice === undefined)
  )
    return []
  try {
    const subtotal = d.lines.reduce(
      (sum, l) => sum + BigInt(lineSen(l.qty!, l.unitPrice!, l.discount)),
      0n,
    )
    const total = subtotal + BigInt(d.totals.tax ?? 0)
    if (total > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError()
    const set: NonNullable<Issue["fix"]>["set"] = []
    if (
      d.totals.subtotal !== undefined &&
      d.totals.subtotal !== Number(subtotal)
    )
      set.push({ path: "totals.subtotal", value: Number(subtotal) })
    if (
      d.totals.tax !== undefined &&
      d.totals.total !== undefined &&
      d.totals.total !== Number(total)
    )
      set.push({ path: "totals.total", value: Number(total) })
    return set.length
      ? [
          issue(
            "TOTAL_MISMATCH",
            set.at(-1)!.path,
            source.totals,
            "The line amounts add up to " +
              formatRM(Number(subtotal)) +
              " before tax.",
            "error",
            {
              params: { subtotal: Number(subtotal) },
              fix: { label: "Use calculated amounts", set },
            },
          ),
        ]
      : []
  } catch {
    return [
      issue(
        "TOTAL_MISMATCH",
        "lines",
        source.totals,
        "Check the line discount and amount limits.",
      ),
    ]
  }
}
const timing: Rule = (d, _s, now) => {
  const age = now.getTime() - Date.parse(d.issueDate)
  return age >= 0 && age <= 72 * 3_600_000
    ? []
    : [
        issue(
          "ISSUANCE_WINDOW_EXCEEDED",
          "issueDate",
          source.time,
          "Review the issue time. It is outside the demo issuance window.",
          "error",
          {
            fix: {
              label: "Use current time",
              set: [{ path: "issueDate", value: now.toISOString() }],
            },
          },
        ),
      ]
}
const confidence: Rule = (d, _s, _n, confirmed) =>
  Object.entries(d.confidence).flatMap(([field, score]) => {
    const value = read(d, field)
    if (
      score >= 0.7 ||
      (value !== undefined &&
        Object.hasOwn(confirmed, field) &&
        isDeepStrictEqual(confirmed[field], value))
    )
      return []
    return [
      issue(
        "LOW_CONFIDENCE",
        field,
        source.confidence,
        "Check the captured value.",
        "warning",
        { params: { score } },
      ),
    ]
  })
const rules: readonly Rule[] = [
  required,
  identity,
  codes,
  totals,
  timing,
  confidence,
]
export function validate(
  d: OrderDraft,
  s: SellerProfile,
  now: Date,
  confirmed: Confirmed = {},
): Issue[] {
  return rules.flatMap((rule) => rule(d, s, now, confirmed))
}
export function assess(
  d: OrderDraft,
  s: SellerProfile,
  now: Date,
  confirmed: Confirmed = {},
): Validation {
  const issues = validate(d, s, now, confirmed),
    route = routeFor(d, s)
  const requestFields: Validation["requestFields"] =
    d.buyer.type === "business"
      ? (["buyer.tin", "buyer.brn"] as const).filter((field) =>
          issues.some((i) => i.field === field && i.severity === "error"),
        )
      : []
  return {
    issues,
    route,
    requestFields,
    ready:
      route === "individual" &&
      !issues.some(
        (i) =>
          i.severity === "error" ||
          i.code === "USE_GENERAL_TIN" ||
          i.code === "LOW_CONFIDENCE",
      ),
  }
}
// Recompute the offered fix against the current input. Never accept client patch paths or values.
export function applyFix(
  d: OrderDraft,
  s: SellerProfile,
  now: Date,
  selection: Pick<Issue, "code" | "field">,
): OrderDraft {
  const fix = validate(d, s, now).find(
    (i) => i.code === selection.code && i.field === selection.field,
  )?.fix
  if (!fix) throw new RangeError("No current fix for this issue")
  const next = structuredClone(d)
  for (const change of fix.set) {
    const parts = Field.parse(change.path).split("."),
      key = parts.pop()!
    const parent = read(next, parts.join("."))
    if (!parent || typeof parent !== "object")
      throw new RangeError("Missing fix target")
    Reflect.set(parent, key, change.value)
  }
  return OrderDraft.parse(next)
}
