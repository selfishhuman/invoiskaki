# B2 · Review the handwritten receipt

Start a **fresh fixture 04** from Home and open its saved review. Expand **View original demo receipt** to compare the handwriting with the captured lines. This source image is the bundled synthetic example. The app does not retain arbitrary uploaded images.

| Receipt detail | Amount |
|---|---:|
| 3 trays of kuih muih × RM45.00 | RM135.00 |
| 2 trays of mee goreng × RM60.00 | RM120.00 |
| Calculated payable with RM0.00 tax | **RM255.00** |
| Handwritten payable | **RM265.00** |
| Difference | **RM10.00** |

1. Choose **Review amounts**. Check the arithmetic and the proposed subtotal and payable. Choose **Cancel** first. Both saved amounts must remain RM265.00, and the draft revision must stay unchanged.
2. If the lines are correct, choose **Confirm RM255.00**. The server recalculates the current fix, saves both amounts together and rechecks the draft. The original captured total and receipt remain visible on reopening. If a line is wrong instead, cancel, choose **Edit invoice details** and correct the line. Review the newly calculated difference before applying any fix.
3. Review the low-confidence **line 2 quantity** against the receipt. Confirm the value or correct it. For **buyer type**, select a type only if the seller knows it from a reliable source. The handwriting alone does not establish it. For a synthetic QA replay, select Individual to exercise the consolidation-only result. A total correction alone never approves these fields or submits the invoice.
4. Repeat in BM. To check competing edits, open the draft twice, start reviewing the amount in the first window, and save a change in the second. The first window must ask you to reload before applying a correction. Neither the newer edit nor the written total may be silently overwritten.

The source total is recorded when new drafts are created. Older drafts can still be corrected, but the UI does not reconstruct original receipt evidence it never stored. Submitted invoices remain locked. For rejected invoices, see the [retry walkthrough](rejected-retry.md). Physical-device rehearsal remains outstanding.
