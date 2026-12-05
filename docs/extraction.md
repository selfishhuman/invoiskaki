# C1 | Offline extraction for QA

C1 replays the six bundled synthetic examples. It works without credentials or a model connection. It does not read arbitrary receipts or interpret new chat text.

## Try it

Use Node 24. On branch `c/c1-extract`, run `npm ci` and `npm run dev`. Open the local URL. Use the English or BM controls.

1. **Sample orders** — choose any example and create a draft. Each selection goes through the extraction endpoint before it is saved.
2. **Paste text** — paste the contents of [the Manglish order](../fixtures/05-manglish-chat.txt). The draft should show RM600 and label it as calculated from the items. A changed price or buyer name should produce a cache miss without creating a draft.
3. **Receipt image** — choose the original [sample PNG](../fixtures/04-handwritten-receipt.png). The draft should keep the handwritten RM265, flag the RM255 line sum and identify both low-confidence fields. Renaming the image is fine. Re-encoding, cropping or photographing it changes the bytes and produces a cache miss.

Run `npm test` and, with the server running, `node scripts/check-extraction.mjs`. The script compares the ID and actual source input for each fixture with the expected JSON and checks a cache miss. It does not save any drafts. Use `node scripts/check-validation.mjs` for the A2 regression checks.

## API handoff

POST /api/extract accepts JSON `{fixtureId}`, JSON `{text,source}` with source `text` or `whatsapp`, or multipart form data with a single file field named `image` (PNG or JPEG). Successful responses are `{draft,derivedFields}` and are never cached by the browser. The draft retains the fixture's source and original issue time. POST /api/drafts sets a fresh issue time exactly once, during creation.

The lookup key is the first 32 hex characters of SHA-256 over UTF-8 `text:` plus trimmed text with LF newlines, or `image:` plus exact bytes. Internal spaces, letter case and amounts are significant. File names and caller-supplied paths are never lookup keys. Only bundled entries are indexed. Incoming text and uploads are not retained by extraction.

The endpoint accepts up to 64 KiB of UTF-8 text or 4 MiB of image bytes. It also bounds streamed JSON and multipart envelopes before decoding. Malformed input returns 400, oversized input 413, unsupported media 415 and an unknown sample or exact-content miss 503 with code CACHE_MISS. The interface offers sample orders after a miss. Live extraction and recording remain unavailable regardless of environment settings. Submission remains disabled.
