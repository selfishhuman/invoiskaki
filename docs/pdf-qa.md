# D3 · Preview and share the demo invoice

On the seller's saved review, choose **Preview saved PDF** for a draft or **Share demo PDF** for a mock-valid invoice. The preview opens at the width of the screen. Choose **Download PDF** to save a file, or **Share PDF** to invoke the device's file-sharing sheet when supported. The seller selects the destination. Nothing is sent automatically. Back, Close and Escape return to the same review.

| Check | Expected result |
|---|---|
| 01 corporate lunch, before and after simulation | The draft says DRAFT on every page. The mock-valid copy shows RM890.00, the simulated reference and the decision time in MYT. |
| 06 after the buyer's TIN reply | Open in BM, complete local submission and download. Payable is RM12,400.00 and the original BRN is retained. |
| 04 with mismatched totals | The draft preserves the stated total. A PDF preview does not correct the draft or mark it ready. |
| Multiple pages and partial drafts | Check the repeated invoice reference, demo marking, status and page count. Line headings repeat on pages with line items. A missing amount displays as a dash. |
| Unavailable native sharing | Download remains available. The downloaded file uses the exact PDF bytes prepared with that preview. |
| Frozen invoice | Change a seller profile field after submission. The invoice keeps the supplier and amounts from the submission snapshot. |

The export uses the existing local PDF library. The supported demo tax profile is MYR, type 06 and zero tax. A draft can display other supplied tax codes. The export does not infer missing tax rates. The built-in font covers the English and Malay fixture text. Unsupported characters cause an explicit export error to avoid altering names or identifiers.

For QA, run the production build and browser suite. Run `npm test -- tests/pdf.test.ts` for the PDF and snapshot checks. To generate synthetic samples locally for visual inspection, set `IK_PDF_EVIDENCE=1` for that test run. Files are written only to ignored `.data/pdf-qa`. Share only synthetic demo artifacts through approved team channels. Keep the seller APIs on loopback. On a physical phone, check opening a downloaded synthetic PDF and file sharing when available. Record device, browser, build and any untested step.

Next core work is the B2 seller correction flow, then integration and rehearsal.
