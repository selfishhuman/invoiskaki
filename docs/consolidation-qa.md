# Consolidation queue QA

Use Node 24. Run `npm ci`, `npm run build`, then `npm start`. Open http://127.0.0.1:3000 on the server. Cache mode is the default. No credentials or OpenAI calls are needed.

## Three-minute walkthrough

1. Open **Consolidation Queue** from Home or Menu. Select **Add daily sales** to see the current-month dates and totals.
2. Add or open a date and enter items with a name, quantity and unit price. Save the day. The queue shows the sum of the saved items.
3. Press **Submit monthly invoice** to include all saved dates. Watch **Submitted** change to **Mock valid**.
4. Open **Monthly sales dates** to verify which days contributed. Check the batch under **Invoices → Consolidated**, and preview the marked PDF.
5. Repeat in BM. Confirm that an individual invoice or draft cannot appear in monthly sales and that a finalized month cannot be sent again.

**StickBide** checks the physical phone, tap targets, language switch, month/day selection and PDF. **azurekso42** checks stale selection on two tabs, one document/reference per batch, deduplication, rejected-source release, and the distinction between eligible, submitted and mock-valid. **GlennLeeWenHan** can say that sellers choose eligible sales and receive one simulated consolidated invoice. No government filing or deadline determination takes place.

## Comparison with the ten app reference screens

| Screens | Present in this QA build | Differences and remaining work |
|---|---|---|
| 1–2, Opening and Home | Optional Begin screen at /welcome, aggregate mock-valid invoice total, sample orders, pasted text, receipt photos, needs-action navigation and queue shortcut | Direct WhatsApp sync, voice capture and arbitrary document/PDF scan are outside this branch. |
| 3, Invoices | Search, status filters, consolidated batch filter, original order references, rejection review/retry | Cancellation, duplication and credit/debit notes remain deferred. No official verification QR. |
| 4, Rules | Bilingual guide, deterministic demo rules, regime comparison and source links | No automatic legal phase, restricted-sector classification, split-bill detection or filing-deadline assurance. |
| 5–6, Menu and queue | Buyer link history/consent, server cache state, English/BM, manual item entry and one current-month invoice, one simulator document, batch history and PDF | Totals are calculated from individual items. Statutory deadline reminders and Chinese translation are deferred. |
| 7–9, Review states | Missing both company IDs or only the TIN, buyer consent, editable values, confidence checks, local submission and frozen result | Reopening original media is limited to the bundled receipt. Raw live uploads are not retained. Buyer identifiers, seller authentication and production compliance are not verified by this demo. |
| 10, PDF | Demo-marked A4 preview/share/download, simulated IDs and frozen submitted values | Unsigned MYR zero-tax simulation only. No official stamps, signatures, government submission or verification URLs. |

Physical iPhone testing is assigned to QA. A public seller URL is outside this build.
