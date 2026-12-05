# InvoisKaki | Shared engineering contract

@selfishhuman owns the implementation and contract. A–D below identify modules for the build tickets. Update schemas, example, tests and affected tickets together. All paths below are relative to the repo. [UX and acceptance cases](../invoiskaki_product_ux_specification.md) define visible behaviour.

## Data

Use strict Zod input schemas and inferred TS types. Separate incomplete editable input from complete submission output. Missing values stay absent and surface issues. Never manufacture zero or an identifier to satisfy a schema. Use the six [examples](../fixtures/manifest.json) as executable input shapes.

- Address has line1, optional line2, city, postcode, state code and country MYS. Support partial capture.
- Optional individualRequested and restrictedActivity are explicit seller inputs. An explicit individual request is honoured in either demo regime. See [A2 examples](validation.md). OrderDraft has source (whatsapp, photo, text or reserved voice), buyer, lines, totals, issueDate (UTC ISO), confidence (field path to 0…1). Buyer type is business, individual or unknown with optional name, tin, brn, idNo, phone, email and address.
- Lines have description, qty, unit as written, unitPrice, optional line discount, classification and taxType. Amounts including totals.subtotal, tax and total are integer sen in MYR. Parse decimals exactly, round line amounts to sen, subtract line discounts once, then sum. Preserve stated totals, flag mismatches and mark calculated values separately. Refresh issueDate once on creation, including cached inputs. No silent clock reset during validation.
- SellerProfile has name, tin, brn, msic, msicDescription, sstRegistered, optional sstNo, address, phone, optional email and regime (full or relaxation). Seed synthetic catering data. MSIC belongs to seller.
- Issue has code, field, severity (error, warning, info), rule citation or demo assumption, English message, optional params and optional fix {label,set:[{path,value}]}. Allowlist patch paths. Explanation has code, field, text in the requested language. Preserve count, order and facts.
- DraftRecord wraps id, invoiceNo (INV-YYYY-NNNN), revision, draft, confirmed fields tied to values, derived fields, route (undecided, individual or consolidation), status, timestamps and optional frozen submission snapshot. Store source privately if retained. Keep link tokens and mock records separate. Save atomically and reject stale revisions. Display dates in Asia/Kuala_Lumpur.

## Demo rules

Treat [the supplied notes](../prep-data/rules-cheatsheet.md) as provisional scenario inputs. No automatic legal eligibility determination. Source tables are snapshots. Review the [official guidance](https://www.hasil.gov.my/e-invois/), [invoice SDK](https://sdk.myinvois.hasil.gov.my/documents/invoice-v1-0/) and [submission SDK](https://sdk.myinvois.hasil.gov.my/einvoicingapi/02-submit-documents/) before any real use. The demo does not establish compliance.

Implement validate(draft, seller, now) as pure functions returning Issue[]. Keep one registry and one shared readiness predicate. Block errors, unknown route for submission, outstanding human checks and incomplete payloads. Warnings alone allow progress. An address warning can use a documented missing-value representation in the simulator only. Never assert it is production-valid.

- Business requires TIN and BRN. MISSING_BUYER_TIN, MISSING_BUYER_BRN and INVALID_TIN_FORMAT can trigger a request. A bad BRN uses MISSING_REQUIRED_FIELD with buyer.brn path. Missing business address is a warning. Unknown type needs review. Never substitute a general TIN for a business.
- For an individual, missing TIN alone is no error. An eligible ID-only example offers USE_GENERAL_TIN with EI00000000010 and retains the ID. Require user confirmation. Full regime, total strictly above 1,000,000 sen and no usable individual identity gives OVER_10K_INDIVIDUAL. Relaxation offers CONSOLIDATION_ALLOWED instead. Test both and the boundary. Track explicit requests and INDIVIDUAL_ONLY_ACTIVITY separately. Never infer restricted activities from free text. Eligibility alone does not create a batch. GET /api/consolidation lists complete eligible source order revisions by Malaysian sale date. POST accepts {month,orders:[{id,revision}]} and rechecks every selection atomically. A batch accepts 1–100 unlocked, same-month, unrestricted, non-retry sales with resolved checks, at most 1,000 lines and zero tax. The source order date may precede the individual 72-hour invoice window. The new batch has its own current issue time. Each batch produces one unsigned General Public document through the existing local simulator, with the general demo TIN accepted without personal ID only on this internal batch path. Submitted and valid batches lock their sources. Rejection preserves the batch snapshot and releases the sources. No unconfirmed auto-batching, external filing or statutory deadline calculation. See [QA and module comparison](consolidation-qa.md).
- TOTAL_MISMATCH compares stated and computed amounts and offers a fix. ISSUANCE_WINDOW_EXCEEDED checks the supplied 72-hour demo window using injected now. LOW_CONFIDENCE below 0.7 requires confirmation, cleared only for the unchanged value. MISSING_REQUIRED_FIELD covers other gaps.
- INVALID_CODE checks the reference tables. TAX_TYPE_MISMATCH checks the non-SST demo profile against type 06 and zero tax. Demo defaults 022 and 06 must be visible and editable. Keep tentative TIN format, restricted activity mapping, seller MSIC selection and unit fallback C62 marked for lead verification. Do not present local error codes as agency codes.

## HTTP handoffs

The seller review endpoint accepts two additional revision-checked actions. `addLine` appends a seller-supplied item with a required description and optional quantity, unit, unit price and line discount. Money uses integer sen. The same demo code defaults as capture apply to the new line. `removeLine` deletes the selected zero-based index from the specified revision and reindexes its remaining field metadata. Both actions preserve captured and saved totals, revoke outstanding buyer links for the old revision and rerun draft checks. A mismatched total requires a separate confirmed fix. A draft with no lines remains editable and cannot be submitted.

JSON by default. Parse both request and response. Use a consistent {error:{code,message}} envelope for app failures. The mock uses its own SDK-shaped responses. A supplies typed interfaces, storage primitives and failing-closed stubs (503 while absent). Replace stubs as their tickets land.

| Module | Route under /api | Contract |
|---|---|---|
| A | GET fixtures, GET/PATCH seller | Manifest with demo drafts, current profile or updated profile |
| A | GET/POST drafts, GET/PUT drafts/[id] | List summaries with buyer type, amount, timestamps, route, needsAction, first blocking reason and optional mock reference (no buyer identifiers or raw input), create from {draft}, fetch record, save {revision,draft,confirmed}. Return current record on success |
| A | POST validate | {draft,seller,confirmed?} → {issues,route,ready,requestFields}. Submit always reloads trusted data |
| B2 | POST drafts/[id]/review | Revision plus one action. Fix accepts the issue code and field, then computes the current patch on the server. Edit saves one allowlisted field. Confirm records the reviewed value for a current low-confidence field. Return the saved draft or a conflict. |
| B2 | POST drafts/[id]/retry | Given the current rejected revision, atomically archive its result and open the next editable revision under the same invoice number. No automatic send. |
| B2 | GET drafts/[id]/attempts and GET drafts/[id]/attempts/[revision] | Previous rejection summaries or the read-only original record. Use the PDF endpoint with attempt set to its archived revision for the original PDF. |
| B2 | POST drafts/[id]/retry/supplier | Update one invoice-specific supplier TIN, BRN or MSIC with revision checking. An unrelated shared-profile edit alone cannot authorize resubmission. A retry requires a changed invoice payload and an explicit submit. |
| B2 | GET drafts/[id]/receipt | Returns the original uploaded JPEG, PNG or PDF (or the synthetic example for fixture 04). POST /api/receipt-capture extracts and atomically creates the draft and original receipt in private SQLite. No original is saved on capture failure. Only the seller listener serves originals, with no-store headers. Original capture metadata survives correction. |
| C | POST extract | {fixtureId}, {text,source} or multipart image → {draft,derivedFields}. See [C1 limits and exact-match rules](extraction.md). 503 on unknown cache input |
| C | POST explain | {issues,lang} → {explanations}. lang is ms or en |
| D | POST drafts/[id]/buyer-request, GET requests | {revision,lang} → {formUrl,message,waLink,expiresAt,fields}. List request metadata and states |
| D | GET/POST buyer-form/[token] | Minimal public context and requested paths. Accept only requested values plus consent |
| D | DELETE drafts/[id]/buyer-request | Seller revokes one pending request with its non-secret requestId and draft revision. History distinguishes completed, pending, revoked and expired. |
| D | POST drafts/[id]/submit, GET drafts/[id]/status | Submit {revision}, return saved status and mock IDs. Poll for terminal result |
| D | GET drafts/[id]/pdf | A4 PDF from current draft or frozen snapshot. Optional lang=en or ms and view=inline (default), download or preview. Preview returns paged drawing data, filename and the same PDF bytes in base64. |

A owns enrich, money, rules, codes and store. Pass derivedFields through create when present. B owns seller pages including /review/[id], preview modal, navigation and shared display language. C exports deterministic explanation, fix-label and buyer-message helpers. D owns /f/[token], buyer translations, request services, UBL, mock and PDF. D calls C's helper through A1's interface. Keep the public form separate from seller APIs. Use a trusted local demo only. Require seller authentication and transport protection before hosting externally.

## Privacy and document lifecycle

Generate at least 128 random bits per request, store only a digest and expire after 30 minutes by default. Return the raw URL at creation only. Copy it while available, otherwise regenerate and revoke the old token. Scope to draft and fields. Recompute allowed missing fields on use, reject extra or stale edits, enforce consent, consume atomically and revalidate. Do not disclose other IDs or full draft. Suppress token logging, caching and referrers. Use APP_BASE_URL for reachable links. A phone cannot use the laptop's localhost.

Build UBL 2.1 JSON using the [unsigned sample](../prep-data/ubl-invoice-1.0-sample.json). Encode the exact UTF-8 bytes as base64 and hash those bytes with SHA-256 hex. POST /api/v1.0/documentsubmissions/ locally. Follow [envelope and limits](../prep-data/submit-api.md). Return 409 on failed app preflight, 422 and Retry-After on identical payload within ten minutes. Persist accepted and rejected entries separately. Poll GET /api/v1.0/documents/{uuid}/details. Independently check decoded structure, hash, totals, identifier shape and time. Simulate Submitted then Valid or Invalid. Store a snapshot and simulated time. Never issue real credentials, signatures or verification links.

## D2 simulator handoff

Draft submission returns HTTP 202 and submitted on local acceptance. Poll the status endpoint for valid or invalid, simulator IDs, decision time and an optional reason. The snapshot freezes seller, complete order, invoice reference and submission time. D3 reads those saved values. The current mock supports unsigned MYR, tax type 06 and zero tax. See the [simulator acceptance guide](simulator-qa.md).

## C2 language handoff

Import `explainIssue(issue, lang)` and `fixLabel(issue, lang)` from `@/lib/explain` for the review screen. The explanation endpoint uses the same templates. Rendering an explanation or fix label never changes the draft. For D1, call `buyerMessage(record, validation.requestFields, formUrl, lang)` with a fresh server assessment and the form URL just issued. A null result means no message should be offered. A string is a preview for the seller to share manually. The helper stores and sends nothing.

## Opt-in live capture

The [live capture guide](live-capture.md) documents server configuration, privacy and media limits. GET /api/capture-mode returns only a live boolean. POST /api/extract accepts JSON, a JPEG/PNG/PDF receipt under the image field, or a single audio file under the audio field. The seller routes /api/extract, /api/receipt-capture and /api/explain all require the x-invoiskaki-live header set to 1 for provider use, on a server explicitly set to live mode. An exact offline sample takes precedence. The explanation response adds mode (live or template) only for opted-in requests. The extract-only endpoint does not persist input. The seller receipt-capture endpoint deliberately retains original receipt bytes with the draft. Voice and text capture do not archive the original media or transcript.
