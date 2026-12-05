# Team rehearsal

Use this candidate for the three core journeys. It combines the B2 receipt corrections from `d733389` with the language and touch-target fixes originally released in `c87f5d2`. Rejected-submission retry is a separate development branch. The earlier [QA release](https://github.com/selfishhuman/invoiskaki/releases/tag/qa-c87f5d2) is a fallback without the B2 editor.

## Start a fresh demo

Use Node 24. Extract the attached prebuilt QA ZIP to an empty folder. Run `npm ci` once, then `npm start`. If using a source checkout, run `npm run build` before `npm start`. Open [the seller app](http://127.0.0.1:3000). No key is needed. The fresh folder starts with no saved invoices. Leave any earlier demo data in its original folder.

Keep the seller server on loopback. For a second phone, set the buyer origin before starting the seller and follow the [buyer-only gateway instructions](buyer-qa.md#try-it-on-a-phone). If the venue network prevents the handoff, keep the demo on the laptop and use a private browser window for the buyer. Never record a bearer link or use real customer details.

## Run the three journeys

Pick EN or BM before capture. Start fresh drafts for the second language.

| Fixture | What to do | What to verify |
|---|---|---|
| 01 corporate lunch | Create the draft, submit to the local simulator, wait, then preview and download the PDF. | RM890.00. Submitted appears before Mock valid. The saved file names the same invoice and selected language. |
| 06 Ahmad Catering | Create the draft, reopen the exact invoice from the ledger by searching 12400, then ask the buyer. On a second device or private window, enter the synthetic company TIN and give consent. Return to the seller, submit and download the PDF. | RM12,400.00. Only one TIN field appears. The existing BRN remains. The seller can proceed after the reply and the matching demo PDF opens. |
| 03 wedding | Open a new draft under the full regime. In Menu select relaxation, reopen the same draft, then restore full. | The full regime flags missing individual identification. Relaxation allows consolidation only. The original blocker returns and individual submission remains unavailable. |

For the other fixtures, test both identifiers on 02, use the [receipt correction walkthrough](seller-corrections.md) on 04, and confirm 05 shows a calculated RM600.00 without a business buyer request.

## Evidence and outstanding work

The kit, strict typecheck, 71 unit tests and production build passed in a fresh rehearsal checkout. Each of the 17 browser scenarios passed in Chrome and Edge at 390 px, including six new English and BM pitch scenarios. The independent all-fixture audit passed 21 regression checks and six simulator checks. It found no overflow or undersized visible links on the seller screens it measured.

| Owner | Remaining check |
|---|---|
| [StickBide · mobile QA](https://github.com/selfishhuman/invoiskaki/issues/11) | Test a physical phone on the trusted network. Try the native share sheet, cancel without sending, then open the PDF and check the resized links. Record device, browser, language and build. |
| [azurekso42 · integration](https://github.com/selfishhuman/invoiskaki/issues/12) | Repeat the consent-to-PDF flow and the stale/cancelled RM265 to RM255 correction. Record expected and actual results on the candidate commit. |
| [GlennLeeWenHan · pitch and UI research](https://github.com/selfishhuman/invoiskaki/issues/13) | Time the pitch on this build, confirm the organizer's submission requirements and identify any wording that needs a lead fix. |
| selfishhuman · lead | Triage findings, integrate the separately tested retry work when ready and rerun the suite before selecting the final demo commit. |

Both automated browser runs used Chromium on Windows and separate browser contexts for the two parties. Physical iOS/Android, venue Wi-Fi, native sharing, team sign-off and judge access are still open. No live filing or customer sharing took place.
