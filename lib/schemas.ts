import { ReceiptMime } from "./receipt"
import { z } from "zod"

const text = z.string().trim().max(500)
const required = text.min(1)
const sen = z.int().nonnegative()
const timestamp = z.iso.datetime()
const revision = z.int().positive()
export const Language = z.enum(["en", "ms"])
export const Source = z.enum(["whatsapp", "photo", "text", "voice"])
export const Address = z.strictObject({
  line1: required,
  line2: text.optional(),
  city: required,
  postcode: z.string().regex(/^\d{5}$/),
  state: z.string().regex(/^\d{2}$/),
  country: z.literal("MYS"),
})
const editableAddress = z
  .strictObject({
    line1: text,
    line2: text,
    city: text,
    postcode: text,
    state: text,
    country: z.literal("MYS"),
  })
  .partial()
export const SellerProfile = z.strictObject({
  name: required,
  tin: required,
  brn: required,
  msic: required,
  msicDescription: required,
  sstRegistered: z.boolean(),
  sstNo: text.optional(),
  address: Address,
  phone: required,
  email: z.email().optional(),
  regime: z.enum(["full", "relaxation"]),
})
export const SellerPatch = SellerProfile.partial().refine(
  (p) => Object.keys(p).length > 0,
)
export const Buyer = z.strictObject({
  type: z.enum(["business", "individual", "unknown"]),
  name: text.optional(),
  tin: text.optional(),
  brn: text.optional(),
  idNo: text.optional(),
  phone: text.optional(),
  email: text.optional(),
  address: editableAddress.optional(),
})
const line = z.strictObject({
  description: required,
  qty: z.number().positive(),
  unit: required,
  unitPrice: sen,
  discount: sen.optional(),
  classification: required,
  taxType: required,
})
const totals = z.strictObject({
  subtotal: sen,
  tax: sen,
  total: sen,
  currency: z.literal("MYR"),
})
export const Field = z
  .string()
  .regex(
    /^(?:buyer\.(?:type|name|tin|brn|idNo|phone|email|address(?:\.(?:line1|line2|city|postcode|state|country))?)|lines\.\d+\.(?:description|qty|unit|unitPrice|discount|classification|taxType)|totals\.(?:subtotal|tax|total)|issueDate)$/,
  )
const fields = z.array(Field).max(4096)
export const OrderDraft = z.strictObject({
  source: Source,
  individualRequested: z.boolean().optional(),
  restrictedActivity: z.boolean().optional(),
  buyer: Buyer,
  lines: z
    .array(
      line
        .partial()
        .extend({ description: text.optional(), unit: text.optional() }),
    )
    .max(1000),
  totals: totals.partial().extend({ currency: z.literal("MYR") }),
  issueDate: timestamp,
  confidence: z.record(Field, z.number().min(0).max(1)),
})
// Structural completeness only. A2 must additionally check identity, route and all rules.
export const CompleteOrder = OrderDraft.extend({
  buyer: Buyer.extend({
    type: z.enum(["business", "individual"]),
    name: required,
  }),
  lines: z.array(line).min(1).max(1000),
  totals,
})
const route = z.enum(["undecided", "individual", "consolidation"])
export const Status = z.enum([
  "draft",
  "submitted",
  "valid",
  "invalid",
  "cancelled",
])
const value = z.union([z.string(), z.number(), z.boolean(), z.null()])
const confirmed = z.record(Field, z.union([value, editableAddress]))
export const SubmissionSnapshot = z.strictObject({
  documentHash: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  draft: CompleteOrder,
  seller: SellerProfile,
  invoiceNo: required,
  submittedAt: timestamp,
  uuid: required.optional(),
  validatedAt: timestamp.optional(),
  submissionUID: required.optional(),
  mockReason: required.optional(),
})
const membership = z.strictObject({month:z.string().regex(/^\d{4}-\d{2}$/), orders:z.array(z.strictObject({id:z.uuid(),invoiceNo:required,revision,day:z.iso.date(),total:sen})).min(1).max(100)})
export const DraftRecord = z.strictObject({
  batchId: z.uuid().optional(),
  batch: membership.optional(),
  id: z.uuid(),
  invoiceNo: z.string().regex(/^INV-\d{4}-\d{4,}$/),
  revision,
  draft: OrderDraft,
  confirmed,
  derivedFields: fields,
  route,
  status: Status,
  createdAt: timestamp,
  updatedAt: timestamp,
  snapshot: SubmissionSnapshot.optional(),
  retryOf: revision.optional(),
  retrySupplier: SellerProfile.pick({ tin: true, brn: true, msic: true })
    .partial()
    .optional(),
  capture: z
    .strictObject({ total: sen.optional(), receipt04: z.boolean(), receiptMime: ReceiptMime.optional() })
    .optional(),
})
export const CreateDraft = z.strictObject({
  draft: OrderDraft,
  derivedFields: fields.default([]),
})
export const UpdateDraft = z.strictObject({
  revision,
  draft: OrderDraft,
  confirmed,
})
export const IssueCode = z.enum([
  "MISSING_BUYER_TIN",
  "MISSING_BUYER_BRN",
  "INVALID_TIN_FORMAT",
  "OVER_10K_INDIVIDUAL",
  "INDIVIDUAL_ONLY_ACTIVITY",
  "TOTAL_MISMATCH",
  "ISSUANCE_WINDOW_EXCEEDED",
  "MISSING_REQUIRED_FIELD",
  "LOW_CONFIDENCE",
  "USE_GENERAL_TIN",
  "CONSOLIDATION_ALLOWED",
  "TAX_TYPE_MISMATCH",
  "INVALID_CODE",
])
export const Issue = z.strictObject({
  code: IssueCode,
  field: required,
  severity: z.enum(["error", "warning", "info"]),
  rule: required,
  message: required,
  params: z.record(z.string(), value).optional(),
  fix: z
    .strictObject({
      label: required,
      set: z.array(z.strictObject({ path: Field, value })).min(1),
    })
    .optional(),
})
export const ReviewAction = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("addLine"),
    revision,
    item: line
      .pick({
        description: true,
        qty: true,
        unit: true,
        unitPrice: true,
        discount: true,
      })
      .partial()
      .required({ description: true }),
  }),
  z.strictObject({
    action: z.literal("removeLine"),
    revision,
    index: z.int().min(0).max(999),
  }),
  z.strictObject({
    action: z.literal("fix"),
    revision,
    field: Field,
    code: IssueCode,
  }),
  z.strictObject({ action: z.literal("edit"), revision, field: Field, value }),
  z.strictObject({
    action: z.literal("confirm"),
    revision,
    field: Field,
    value: z.union([value, editableAddress]),
  }),
])
export const Summary = DraftRecord.pick({
  id: true,
  invoiceNo: true,
  revision: true,
  status: true,
  route: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  isBatch: z.boolean().optional(),
  batchId: z.uuid().optional(),
  buyerType: Buyer.shape.type,
  buyerName: text.optional(),
  total: sen.optional(),
  needsAction: z.boolean(),
  reason: IssueCode.optional(),
  mockRef: text.optional(),
})
export const Explanation = Issue.pick({ code: true, field: true }).extend({
  text: required,
})
export const RequestField = z.enum(["buyer.tin", "buyer.brn"])
export const Validation = z.strictObject({
  issues: z.array(Issue),
  route,
  ready: z.boolean(),
  requestFields: z.array(RequestField),
})
export const ValidateInput = z.strictObject({
  draft: OrderDraft,
  seller: SellerProfile,
  confirmed: confirmed.optional(),
})
export const ExplainInput = z.strictObject({
  issues: z.array(Issue),
  lang: Language,
})
export const ExplainResult = z.strictObject({
  explanations: z.array(Explanation),
})
export const ExtractInput = z.union([
  z.strictObject({ fixtureId: required }),
  z.strictObject({
    text: z.string().min(1),
    source: z.enum(["text", "whatsapp"]),
  }),
])
export const ExtractResult = CreateDraft
export const SubmitInput = z.strictObject({ revision })
export const RetrySupplierInput = z.strictObject({
  revision,
  field: z.enum(["tin", "brn", "msic"]),
  value: required,
})
export const Attempts = z.array(
  z.strictObject({
    revision,
    submittedAt: timestamp,
    validatedAt: timestamp.optional(),
    submissionUID: required.optional(),
    uuid: required.optional(),
    reason: required.optional(),
  }),
)
export const SubmissionStatus = z.strictObject({
  status: Status,
  submissionUID: required.optional(),
  uuid: required.optional(),
  validatedAt: timestamp.optional(),
  reason: required.optional(),
})
export const RequestInput = z.strictObject({ revision, lang: Language })
export const RequestResult = z.strictObject({
  formUrl: z.url(),
  message: z.string(),
  waLink: z.url().nullable(),
  expiresAt: timestamp,
  fields: z.array(RequestField),
})
export const BuyerContext = z.strictObject({
  sellerName: required,
  invoiceNo: required,
  total: sen,
  fields: z.array(RequestField),
})
export const BuyerReply = z.strictObject({
  consent: z.literal(true),
  values: z.partialRecord(RequestField, required),
})
export const BuyerReceipt = z.strictObject({ received: z.literal(true) })
export const RevokeInput = z.strictObject({ revision, requestId: z.uuid() })
export const RevokeResult = z.strictObject({ revoked: z.literal(true) })
export const RequestHistory = z.array(
  z.strictObject({
    requestId: z.uuid(),
    draftId: z.uuid(),
    invoiceNo: required,
    fields: z.array(RequestField),
    createdAt: timestamp,
    expiresAt: timestamp,
    state: z.enum(["pending", "completed", "expired", "revoked"]),
  }),
)
export const ApiError = z.strictObject({
  error: z.strictObject({ code: required, message: required }),
})
export type OrderDraft = z.infer<typeof OrderDraft>
export type DraftRecord = z.infer<typeof DraftRecord>
export type SellerProfile = z.infer<typeof SellerProfile>
export type Issue = z.infer<typeof Issue>
export type Explanation = z.infer<typeof Explanation>
export type Validation = z.infer<typeof Validation>
export type Summary = z.infer<typeof Summary>
export type CreateDraft = z.infer<typeof CreateDraft>
export type UpdateDraft = z.infer<typeof UpdateDraft>
export type SellerPatch = z.infer<typeof SellerPatch>
