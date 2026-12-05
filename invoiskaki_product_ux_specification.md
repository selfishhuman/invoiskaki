# InvoisKaki | Product and mobile UX

Merged build edition · 5 December 2026 · Local demonstration

Puan Aida runs order administration for a Shah Alam caterer. She should be able to take a WhatsApp order, see exactly what is stopping an invoice, and get only the missing details from the buyer without retyping the order.

**EN** From chat to invoice.
**BM** Daripada mesej ke invois.

## What made the cut

| Where the inputs differed | Decision and reason |
|---|---|
| Capture flow versus ledger | Home opens with invoice actions and a prominent capture shortcut. Invoices resumes work. Both open the same review screen so there is one validation state. |
| Native platforms and web | One installable responsive web app for phone browsers and laptop. |
| Business and consumer | Prioritise business buyers. Keep the consumer regime comparison. A buyer type and an invoice route are different fields. |
| Missing details | Business TIN and BRN block. Missing address warns under the demo policy. Ask only for missing or invalid blockers. Allow optional details through seller edits. |
| RM12,400 stories | Keep the wedding regime comparison separate from the corporate TIN case. The latter is blocked by its missing identifier. |
| Mock v1.0 and signed v1.1 | Use the supplied unsigned v1.0 example with UBL 2.1 in the simulator. The API path version is independent. Defer signing, official QR, live filing and production compliance. |
| Languages and cache | Ship BM and EN throughout. Defer Chinese until reviewed. Show cache mode, set on the server so a phone cannot silently enable live calls. |
| Time windows | Check issue age for the demo. Link expiry is our own setting. Cancellation and its separate policy are deferred. |

The original bundle supplied engineering conventions, examples and a mock. The UX proposal supplied navigation, triage, targeted forms and preview. [Engineering details](docs/contract.md) govern the demo rules. The supplied tax assumptions need independent review before real use.

## Identity and interaction

Use **InvoisKaki** everywhere customers see a name. Use lowercase `invoiskaki` for package and repository. Codex is the team's build tool. Keep the supplier's real role visible on the invoice. Use the [chat receipt mark](brand/mark.svg) and [theme](brand/theme.css) in the header, app icon and preview. No agency crests. Use dark teal on light paper, white on deep teal for primary actions, dark text on apricot for Demo, and mint for confirmations. Use the bundled fonts with system fallbacks, 16px inputs, tabular amounts and generous spacing. The seller can switch between light and dark themes. Pair every colour with text or an icon and accessible label.

Write like a helpful colleague. Say “We still need the company TIN” or “Kami masih perlukan TIN syarikat”. Use “Ask buyer” / “Minta maklumat”, “Looks right” / “Betul”, “Submit demo” / “Hantar demo”. Keep **Demo · No filing** or **Demo · Tiada penghantaran rasmi** visible, including in shared files.

Design at 390px first. Use a single column, safe-area padding and 44px targets. Keep one sticky primary action above the keyboard or navigation. On phone detail pages replace tabs with Back and the action bar. Return to the same ledger filter and scroll position. At desktop width place issues beside the form. Announce validation and status changes accessibly. Retain edits and offer retry on failure.

## Seller journey

On an editable draft, **Add item / Tambah item** lets the seller supply a missed line. **Remove item / Buang item** displays the numbered item and requests confirmation. Keep the original receipt amount visible when applicable. Recheck the draft immediately. The seller reviews and explicitly confirms any resulting change to the saved totals.

1. **Home.** At phone widths, show Needs action, View & Edit Drafts and Pending buyer requests before capture, all visible on arrival. Open the matching ledger filter or expand pending requests by invoice. Keep a one-tap capture shortcut beside these actions and show today's count. Make Snap order prominent, with separate gallery and paste options. Offer all demo inputs. The source preview follows the selected input. The handwritten receipt shortcut always opens that sample. Explain a cache miss and let the seller choose a fixture. Show seller, demo regime switch, language and cache state. Use Read → Check → Send.
2. **Invoices.** Search buyer, reference or RM amount. Filter All, Needs action, Drafts and Valid. Use Consolidated to find submitted batch records, including their simulator status. At 900px and wider, selecting a row shows its summary beside the list. Open invoice takes the seller to the full review. On narrower screens the row opens the review directly. Returning restores the selection, search, filter and scroll position. Each card shows buyer, type, invoice route if known, number, local time, payable amount and the next reason or mock reference. Use red for blockers, amber for draft, green for Mock valid and grey for cancelled. Distinguish rejected documents from editable incomplete drafts.
3. **Rules.** A short bilingual guide explains the current demo's checks, seller setting, examples, limits and source links. Mark unverified assumptions. Never use model prose as the rule authority.
4. **Menu.** Show buyer requests with pending, completed and expired states, copy or regenerate, cache indicator and language. Open Consolidation Queue to select eligible saved sales from one Malaysian calendar month and submit them as one unsigned simulator invoice. Show daily and selected totals, original order references and a frozen batch PDF. Hide unavailable actions.
5. **Review.** Header has Back, invoice number, status and preview. Put blocking issues first, followed by buyer and payable total. Show valid checks, missing badges, reasons and field-local fixes. Expand lines, tax and original source on demand. New JPEG, PNG and PDF receipts stay attached to the draft on the seller server. Show the original in review and in field correction, separately from the generated invoice PDF. An issue tap opens and focuses the field. Make amounts, buyer type and details editable. Name the missing detail and suggest where to find it. For uncertain item values, show the saved value beside the check. Optional OpenAI guidance updates the same list. Keep technical codes and rule references available under check details. Acknowledge uncertain values explicitly. Save and recheck after edits, buyer replies or regime changes. Protect unsaved edits from polling.

| State | Primary action | Guard or result |
|---|---|---|
| Reading, saving or checking | Wait with progress | No submit while results are stale or unavailable |
| Local error or unconfirmed value | Fix issues | Focus first relevant field. Edit remains available |
| Only requestable blockers remain | Ask buyer | Show exactly which fields, plus manual Edit |
| Waiting for buyer | View request | Copy, regenerate or edit. Refresh on focus and poll while pending |
| Eligible for consolidation only | Review route | Explain eligibility. No individual submission until its requirements pass |
| Ready | Submit demo | Keep Edit secondary. Recheck on server and prevent double tap |
| Submitted | Check status | Poll until terminal. HTTP 202 alone never means Valid |
| Mock invalid or rejected | Review reason | Keep evidence. Correct in a new revision before retry |
| Mock valid | Share demo PDF | Show simulated reference and time. Lock submitted values |
| Cancelled, when supported | Duplicate as draft | New number, no previous submission or buyer token |

## Buyer journey

Only a business request can create a short, expiring bearer link. Preview a BM or EN WhatsApp message, use the native share sheet, and offer copy or open WhatsApp. The seller chooses whether to send. Never send automatically.

The buyer sees supplier, invoice reference, total, optional masked context and only requested inputs. Use field hints, format checks, language switch and explicit consent to use these details for this invoice. Explain expiry and how to contact the seller. On success show a receipt, close the request and refresh the seller view. Only fresh validation can unlock submission. Expired, consumed or replaced links reveal no record.

## A4 preview and sharing

A full-screen, fit-to-width preview offers Back, Share, Download and Close. Provide download if file sharing is unsupported. Use the same saved amounts as the JSON. Repeat headers and page numbers on long invoices. Mark every page **DEMO · No filing** and every unsubmitted preview **DRAFT**. Show pending, invalid or cancelled states accurately. A mock-valid copy uses the frozen submission snapshot.

- Supplier letterhead, contact, address, registration, TIN, SST if applicable, MSIC and activity.
- Invoice number, type, actual document version, date, currency, buyer identifiers and contact. Include payment, exchange and original reference only when supplied.
- Lines with classification, quantity, price, discount, applicable tax and total. Group tax summary by code and rate. Show before-tax, tax, inclusive and payable amounts. Resolve tax labels from the supplied table.
- Footer with simulated status, mock ID and validation time when available. Omit signatures. Optional QR may point only to a clearly labelled local demo view without sensitive data. Omit it if unavailable.

## Acceptance rehearsal

Use fresh drafts on a single demo server. Run in both languages. The first three rows must work before optional polish. Keep the other bundle examples as regression cases.

| Input | Expected result |
|---|---|
| 01 corporate lunch | RM890.00, no blockers, Submitted then Mock valid, downloadable demo PDF |
| 06 Ahmad Catering | RM12,400.00, BRN already present. Find by amount, ask for TIN alone, answer on a second device, recheck, submit and preview |
| 03 wedding | Same RM12,400.00. Full flags individual details. Relaxation explains consolidation. Switching back restores the blocker |
| 02 new company | RM420.00. Ask for both TIN and BRN in BM. Completing both leaves the address warning without a buyer blocker |
| 04 handwriting | Preserve handwritten RM265.00. Lines sum to RM255.00. Flag TOTAL_MISMATCH and offer correction only after review. Confirm uncertain quantity and resolve unknown buyer type |
| 05 Manglish | 50 × RM12 = RM600.00. No corporate request. Distinguish calculated totals from source amounts |

Check exactly RM10,000 versus one sen over, wrong totals, expired links, duplicate submission, unavailable network and long PDF lines. Use a phone on a trusted hotspot with a laptop fallback. Rehearse the copy link path if native sharing needs a secure browser context.

The optional [live capture mode](docs/live-capture.md) adds pasted WhatsApp messages, receipt photos and uploaded voice notes. The seller sees an OpenAI disclosure before capture. The fixture journeys and deterministic rules remain available offline.

**After the demo** consider manual daily-sales entry and verified filing deadlines, Chinese, cancellations, credit/debit notes, duplication, microphone recording, bookkeeper views and reviewed signed integration. No live endpoint switch ships in the demo.
