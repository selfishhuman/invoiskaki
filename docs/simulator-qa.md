# D2 · Local simulated submission

## Try the two seller journeys

1. Create a fresh **01 Corporate HR lunch** draft. Check the RM890.00 total. Choose **Submit demo** and observe **Submitted · Awaiting simulator**. Within a few seconds the seller should see **Mock valid**, a simulator reference and a check time in MYT. Reload the review and find the same reference under the ledger's Valid filter. Editing is locked.
2. Create fresh **06 Ahmad Catering**. Before the buyer replies, the only requestable field is TIN and the seller cannot submit. Follow the [buyer QA guide](buyer-qa.md), complete consent in a separate browser, then submit the ready RM12,400.00 invoice. Repeat in BM. Keep bearer links and identifiers out of screenshots.
3. On **03 Wedding** compare Full and Relaxation. An unresolved individual identification issue or consolidation-only route must prevent individual submission. A saved name change requires a fresh check. Unsubmitted edits disable the submit button.

## What the simulator checks

The app reloads the draft, revision and seller from SQLite, runs the readiness rules and freezes invoice and seller data. Its unsigned UBL uses the repository's MYR invoice sample and demo code lists. The exact UTF-8 JSON bytes are both hashed and encoded. The seller action and the local HTTP mock endpoint call the same receiver. The seller action runs in a single database transaction without an outbound HTTP request.

An accepted document stays pending for three seconds of simulator time. Reading status, review or ledger then records the terminal result. Immediate checks cover size, encoding, hash, document structure and reference. Terminal checks cover identification, issue time, discounts, line amounts and totals. Mixed batches retain independent accepted and rejected entries. Identical envelopes within ten minutes return 422 with a remaining Retry-After interval. A stale, blocked or locked draft returns 409.

This version supports unsigned MYR invoices with demo tax type 06 and zero tax. Unsupported tax data blocks submission. Incomplete buyer addresses are omitted under the simulator's warning policy. No real filing, signature, model key or network connection is involved.

## Team handoff

**StickBide** checks pending versus valid on a phone, switches languages, reloads and verifies that the submitted invoice cannot be edited. **azurekso42** checks preflight refusal, mixed results, duplicate timing, the stored rejection reason and frozen values. For reproducible automated coverage run `npm test -- tests/mock.test.ts` and the browser suite after `npm run build`. Report the commit, environment, fixture, observed state and remaining untested cases in the existing QA tickets.

## What remains after D2

| Priority | Work | Acceptance evidence |
|---|---|---|
| Next · D3 | A4 PDF generation from the saved snapshot, a DRAFT mark on previews, demo mark on every page, mobile preview/download/share | Open 01 and 06 on a phone, match amounts against UBL and inspect a multi-page invoice. |
| B2 · remaining review work | Edit buyer identity, amounts and lines. Focus the field from its issue, apply offered fixes, confirm uncertain values, finish source/line disclosure, recovery for rejected drafts and contextual primary actions. | On 04 the seller can resolve RM265 versus RM255 deliberately, confirm uncertain values and save without losing an edit. |
| A3 · integration and rehearsal | Integrate reviewed branches, run the full matrix from a clean checkout, physical-device checks, fallback evidence and a timed pitch. | Two languages, tested commit, documented limitations and a repeatable offline demo. |

Offline fixture extraction, bilingual validation and explanations, searchable drafts, targeted consent links and local simulated submission are already implemented on the QA branch. Optional live extraction from arbitrary orders, voice, additional languages and consolidated filing remain outside the hackathon core.
