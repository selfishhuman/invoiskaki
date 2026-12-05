# Glenn’s three-minute showcase

Glenn owns the narrative and Q&A. Selfishhuman owns the technical claims, the seller laptop and the separate live OpenAI credit check. Use fresh synthetic drafts from the same main commit. StickBide operates the buyer phone and azurekso42 verifies invoice numbers and amounts.

| Time | On screen | What Glenn says or shows |
|---|---|---|
| 0:00–0:35 | Capture fixture 01, the corporate lunch, and open its RM890 draft. | “A catering seller receives an order in chat. She can review a draft instead of retyping every line.” For a cached sample, say that it is a repeatable demo input. |
| 0:35–1:30 | Open fixture 06, Ahmad Catering. Add two cups of lime juice at RM2.50 each. Open **Review amounts** and confirm RM12,405.00. | The original RM12,400.00 stays visible. Adding an item cannot silently change what the customer was quoted. Show **Remove item** if asked how to handle a duplicate. |
| 1:30–2:25 | Choose **Ask buyer** after the correction. On the buyer phone, show RM12,405.00, enter the synthetic TIN and consent. Return to seller review. | “The company registration number is already there. We ask for just the missing TIN.” Keep the bearer link off the projector and out of recordings. |
| 2:25–3:00 | Choose **Submit demo**, wait for **Mock valid**, then open the demo PDF. | Point to the same invoice, the corrected line, RM12,405.00 and the demo mark. Explain that the local simulator made the decision shown on screen. |

## Cases for Q&A

| If a judge asks… | Demonstrate or explain |
|---|---|
| “What if the receipt total is wrong?” | Fixture 04 records RM265 in handwriting while its lines sum to RM255. A seller sees both and decides whether to confirm the change. Uncertain quantity and buyer type are reviewed separately. |
| “Why do two RM12,400 orders behave differently?” | Fixture 06 is a business order missing a TIN. Fixture 03 is a wedding order whose buyer identification check changes with the selected demo regime. Relaxation can show eligibility for consolidation. Creating a consolidated batch is outside this build. Restore the full regime afterward. |
| “What else can it read?” | Fixture 05 demonstrates a calculated RM600 from a Manglish order. Live mode supports pasted WhatsApp text, PNG/JPEG receipts and uploaded voice notes; it has no inbox sync or microphone recording. Use a live example only after selfishhuman confirms the venue setup and credit test. |
| “What if the buyer is new or the invoice is rejected?” | Fixture 02 asks for both missing company identifiers. A rejected simulation can be corrected and retried under the same invoice number. The first result and frozen PDF stay available. See the [retry walkthrough](rejected-retry.md). |
| “Who decides whether an invoice is ready?” | AI helps extract values and select guidance. Rules check the saved draft; sellers confirm corrections. The prototype uses a local simulator and does not file with LHDN or establish compliance. |

## Rehearsal agreement

Glenn posts the timed run, one redacted fallback recording or set of screenshots, and unresolved questions on issue #13. Selfishhuman confirms the technical claims and reports the live-credit outcome separately. If the phone cannot reach the buyer gateway, use a separate browser context on the laptop and disclose the substitution. Offline samples need the local server. No API key or internet connection is needed for the three-minute walkthrough.

For the consolidated sales demonstration, follow [the three-minute batch walkthrough](consolidation-qa.md). Use two fixture 05 orders to show RM1,200 in one mock invoice.
