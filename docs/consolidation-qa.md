# Consolidation queue QA

Use Node 24. Run `npm ci`, `npm run build`, then `npm start`. Open http://127.0.0.1:3000 on the server. Cache mode is the default. No credentials or OpenAI calls are needed.

## Three-minute walkthrough

1. On Home, create fixture 05 twice to represent two separate synthetic RM600 sales. Each has its own invoice number. Open **Consolidation queue** from Home, Menu or an eligible order.
2. Choose the month. Tick one sale and check RM600. Tick the second and check RM1,200. Untick either to see the amount change. A calendar day shows its eligible sales total. Only checked sales will be submitted.
3. Select both, then press **Submit one batch to simulator** once. One new invoice opens. Watch **Submitted** change to **Mock valid**. Expand **Selected orders** to see both original invoice numbers and amounts.
4. Preview/download the batch PDF. Check RM1,200, both order lines, General Public and the demo marking. Open a source order and follow **View batch** back. In **Invoices → Consolidated**, find the same saved result. The two source orders are no longer selectable.
5. Repeat a selection in BM. For the explanation update, review fixture 04 in both languages, check its uncertain quantity and open the technical details. Existing offline checks do not consume credits.

**StickBide** checks the physical phone, tap targets, language switch, month/day selection and PDF. **azurekso42** checks stale selection on two tabs, one document/reference per batch, deduplication, rejected-source release, and the distinction between eligible, submitted and mock-valid. **GlennLeeWenHan** can say that sellers choose eligible sales and receive one simulated consolidated invoice. No government filing or deadline determination takes place.

## Comparison with the ten app reference screens

| Screens | Present in this QA build | Differences and remaining work |
|---|---|---|
| 1–2, Opening and Home | Branded capture landing, sample orders, pasted text, receipt photos, uploaded voice, overview, needs-action navigation and queue shortcut | No separate Begin screen, aggregate submitted-RM dashboard, direct WhatsApp sync, in-app voice recording or arbitrary document processing. Receipt PDF upload is supported. |
| 3, Invoices | Search, status filters, consolidated batch filter, original order references, rejection review/retry | Cancellation, duplication and credit/debit notes remain deferred. No official verification QR. |
| 4, Rules | Bilingual guide, deterministic demo rules, regime comparison and source links | No automatic legal phase, restricted-sector classification, split-bill detection or filing-deadline assurance. |
| 5–6, Menu and queue | Buyer link history/consent, server cache state, English/BM, monthly eligible sales by day, per-order selection, one simulator document, batch history and PDF | Daily sales come from captured orders. No standalone daily-total entry, statutory deadline reminders or Chinese translation. |
| 7–9, Review states | Missing both company IDs or only the TIN, buyer consent, editable values, confidence checks, local submission and frozen result | Sellers can reopen new PNG, JPEG and PDF receipt uploads. Historical live media, voice notes and transcripts cannot be reopened. Buyer identifiers, seller authentication and production compliance are not verified by this demo. |
| 10, PDF | Demo-marked A4 preview/share/download, simulated IDs and frozen submitted values | Unsigned MYR zero-tax simulation only. No official stamps, signatures, government submission or verification URLs. |

Physical iPhone testing is assigned to QA. A public seller URL is outside this build.
