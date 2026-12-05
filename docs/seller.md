# B1 | Seller app QA

Use branch `b/b1-seller`, Node 24 and a local server. After `npm ci`, run `npm run dev` and open the printed URL. Use synthetic orders only. The original sample inputs still replay locally. A newly photographed order normally misses the cache. Use the original receipt PNG for a successful gallery replay.

## What to test

- Home displays the seller, active demo regime, cache mode, Malaysia-day creation count and outstanding action count. Snap order requests the rear camera where the browser supports it. The capture popup starts on Paste text and also supports receipt images from the gallery. Turn on Use OpenAI for new text or receipts before creating a draft with content outside the offline cache.
- Create the corporate lunch (01) and Ahmad Catering (06). Use All invoices or the Invoices tab to open the ledger. Search for Ahmad, the invoice reference or RM12,400.00. The same amount can match several buyers. Open the named card and verify the invoice number.
- Filter Needs action. Open a result, switch EN/BM and go back to the ledger. Check the filter, search and scroll position. Reload a review URL directly. Only language preference is saved in browser storage.
- Switch the demo regime on Home or Menu and inspect the wedding fixture under both settings. Rules explains the demo assumptions. Menu labels buyer requests unavailable until D1. Filing remains disabled.
- Check at 390px, navigate by keyboard, and inspect home-screen installation on an actual supported phone over a secure connection. Camera hardware and OS install prompts depend on the device. Do not expose the unprotected demo server publicly.

## Repeatable checks

Run `node scripts/check.mjs`, `npm run typecheck`, `npm test` and `npm run build`. For browser checks, install Chromium once with `npx playwright install chromium` and run `npm run test:e2e` after building. On a machine with Microsoft Edge, set PW_CHANNEL to msedge to use it instead. Browser tests start a separate loopback server on port 3145 with an isolated SQLite directory under ignored .data.

The app includes a standalone web manifest, branded 192px and 512px PNG icons, and a service worker with a generic bilingual fallback for disconnected navigation. The worker never caches HTML, invoice records or API responses. Installation needs localhost or HTTPS and browser support. See [the Next.js PWA guide](https://nextjs.org/docs/app/guides/progressive-web-apps).
