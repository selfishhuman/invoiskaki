# D1 buyer handoff

**Pass condition for fixture 06.** A seller requests the missing company TIN for Ahmad Catering's RM12,400 order. The buyer enters one identifier, ticks consent and receives a receipt. The seller's saved review refreshes to ready. The existing BRN stays unchanged. Continue with the [D2 simulator walkthrough](simulator-qa.md) to submit it locally. PDF is the next ticket.

## Try it on the same laptop

1. Use Node 24. Run `npm ci`, `npm run build` and `npm start` on the D1 branch. With the default local configuration, open the [seller app](http://127.0.0.1:3000). No key is required.
2. Select **Ahmad Catering** (fixture 06), create a fresh draft, then choose **Ask buyer**. Review the message and copy the link. Nothing is sent automatically.
3. Open the link in a separate browser or private window. Verify the supplier, invoice number and RM12,400.00. Switch EN/BM. The only text field should be company TIN. No buyer address, existing identifier or seller navigation should appear.
4. Enter the synthetic TIN `C20000001111`. Try to submit with consent unchecked. Then tick consent and send. The buyer should see **Details received** or **Maklumat diterima**. The original seller window should refresh within a few seconds when there are no unsaved edits. Check **Menu → Buyer requests** for the completed entry. Reopening the link should reveal no invoice details.

## Try it on a phone

Use a trusted local network and synthetic data. Run the seller on loopback. On the laptop, set `APP_BASE_URL` to the buyer gateway's address **before starting the seller**. Start the separate buyer-only gateway in another terminal. For example, if the laptop's private Wi-Fi address is `192.168.1.25`, use these PowerShell commands, substituting the actual address.

Seller terminal, after building:

```powershell
$env:APP_BASE_URL = "http://192.168.1.25:3100"
npm start
```

Buyer gateway terminal, in the same checkout:

```powershell
$env:BUYER_HOST = "192.168.1.25"
npm run buyer:serve
```

Keep both processes running. Create a **fresh** link after setting the address. Only the buyer form is served on port 3100. Keep port 3000 on loopback and avoid public tunnels or port forwarding. If devices cannot reach one another on the venue Wi-Fi, use two browser contexts on the laptop and mark physical-phone access untested.

## QA evidence

### Retest the language and mobile link fixes

Use the branch `fix/qa-buyer-language-touch-targets` with Node 24. In your own clone run `git fetch origin`, `git switch --detach origin/fix/qa-buyer-language-touch-targets`, `npm ci`, `npm run build` and `npm start`. Open the seller app on localhost. For a second phone, follow the buyer gateway instructions above.

1. **StickBide** — At 390 px, open fixture 06 in English and choose **Ask buyer**. Switch to BM and back. The preview and share sheet should match the selected language and ask only for the TIN. Cancel the share sheet without sending. Check **Menu → Buyer requests**. The invoice link and header home link should each have at least a 44 × 44 px tap area and open with Enter.
2. **azurekso42** — On fixture 02, create a request in BM and switch to English. The same link and expiry should remain, the message should ask for TIN and BRN, and the original link should still accept one consented reply. Check history for a single completed request.
3. **GlennLeeWenHan** — Review the English and BM wording for the pitch. Use a redacted screenshot if a wording change is needed. Never include an active link.

| Owner | Check | Expected |
|---|---|---|
| StickBide | 06 on two clients, phone layout, keyboard, English and BM, copy/share fallback | One TIN input and explicit consent. Ready state on the seller, receipt on the buyer. |
| azurekso42 | 06, then fixture 02 | 06 preserves BRN. 02 requires both TIN and BRN. The address warning on 02 remains visible. |
| azurekso42 | Replace, revoke, change the seller draft, wait 30 minutes or retry a completed link | No stale reply is saved. An inactive link reveals no invoice. A failed format or consent check leaves a valid link usable. |
| azurekso42 | Request history and buyer listener | History contains state and requested field names. No raw tokens or entered identifiers. Seller APIs cannot be reached through the buyer gateway. |

Record commit, browser/device, language and expected/actual result in [mobile QA](https://github.com/selfishhuman/invoiskaki/issues/11) or [integration QA](https://github.com/selfishhuman/invoiskaki/issues/12). Keep live form URLs and identifiers out of tickets, screenshots and recordings. A two-browser automated pass does not verify a physical phone or venue Wi-Fi.
