# Correct and retry a rejected demo invoice

Open the rejected invoice in seller review. Read the simulator reason and choose **Correct rejected invoice**. The app freezes that result in **Rejection history**, keeps the same invoice number and opens a new editable revision. Opening the correction does not submit anything.

1. Use **Edit invoice details** to correct a value against its source. For a rejected supplier identifier, the supplier TIN, BRN and MSIC choices on this screen affect only this invoice. The shared seller profile remains unchanged.
2. Choose **Retry demo submission** after resolving the draft checks. A change to the shared seller profile alone cannot trigger a retry. Confirm the correction on this invoice. Stale revisions, unchanged payloads, buyer-detail blockers and duplicate submissions still use the ordinary server-side checks.
3. Wait for the simulator decision. Under **Rejection history**, choose **View original result** to reopen the previous reason, time, simulator IDs and frozen PDF. A rejection at receipt has a submission reference. An invoice accepted for a later check also has a document reference and decision time. These records remain available after reload and after another rejection or a successful retry.

## Rehearse with synthetic data

For a local example with no shared-profile changes, create a fresh fixture 01 draft. In **Edit invoice details**, add the synthetic text `check-source` to the optional **Buyer ID** and save. Submit to the local simulator. Its independent identifier check returns **Mock invalid** with reason **PARTY_IDENTITY**. The synthetic business fixture has a TIN and BRN and its source contains no separate buyer ID. Open the correction, clear the added Buyer ID, save and retry. The invoice should reach **Mock valid** while its first result stays **Mock invalid**. Never remove a real identifier to make validation pass.

For the automated intake-rejection example, the isolated test server starts with an invalid demo MSIC. The seller corrects the MSIC on the retry revision in BM. The test checks that the shared profile stays unchanged and restores the isolated test profile afterward.

No government filing or automatic retry occurs. Keep production credentials, customer data and private links out of QA evidence.
