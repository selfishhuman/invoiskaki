# Live order capture
This QA branch starts at the private QA release `ec67198`. Seller access must stay on loopback. All invoice submissions still go to the local simulator.

## Running the two modes
Use Node 24. From this checkout run `npm ci` and `npm run build`. Offline is the default. To force a fully offline rehearsal, set `$env:DEMO_CACHE='1'` in PowerShell and run `npm start`. All six original samples and the rule explanations work without a key or internet.

For the live rehearsal, provide the server credential in this checkout's ignored `.env.local`, set `$env:DEMO_CACHE='0'` in the server terminal, and run `npm start`. Only the boolean live-mode status is sent to the browser. A second browser cannot switch the server into live mode. Reverting the server setting to 1 and restarting restores offline-only operation.

1. Open Home. Paste a WhatsApp order, choose a PNG/JPEG receipt, or select a short OGG/Opus, M4A, MP3, WAV or WebM audio file. This is paste/upload, with no WhatsApp account access or inbox sync. Voice capture accepts an existing file. The app does not record the microphone.
2. Choose **Create draft**. Input is limited to 64 KiB of UTF-8 text or 4 MiB per file. Exact bundled inputs replay locally even in live mode. Use only material you have permission to send to OpenAI. Private uploads and transcripts are never added to the fixture cache. Extracted fields remain on the demo server.
3. Check the source, especially names, identifiers and amounts. Unobserved values remain missing. A typed currency other than MYR is unsupported. The server keeps written totals, labels derived sums and requires review of photo/voice fields. Never submit an incomplete draft to bypass review.
4. On an invoice with issues choose **Explain checks with OpenAI**. Only issue codes and permitted guidance choices reach the provider. The app keeps each deterministic rule message and lets the model choose relevant, reviewed guidance. A failure restores the template. The model cannot decide eligibility, change an amount or send an invoice.
5. If live capture times out, is rate-limited or cannot read an order, retry or choose a bundled example. An unknown order cannot become an unrelated demo invoice.

## Deployment and private files
The key stays server-side. Keep all real env files, local databases, keys and raw media out of source control, logs, chat and shared ZIPs. Use a clean Git archive of a reviewed commit for sharing. Never zip a working checkout or copy its data directory. The optional demo-settings.example template contains defaults only. No .env file is included in the QA checkout. Environment files are excluded by the archive attributes. Run tests with no external network. For a paid manual smoke check use synthetic inputs only.

The provider uses [structured Responses output](https://developers.openai.com/api/docs/guides/structured-outputs), [image input](https://developers.openai.com/api/docs/guides/images-vision) and [audio transcription](https://developers.openai.com/api/docs/guides/speech-to-text). Set server-only `OPENAI_CAPTURE_MODEL`, `OPENAI_TRANSCRIBE_MODEL` or `OPENAI_TIMEOUT_MS` to override defaults. The default capture and transcription models are `gpt-4.1-mini` and `gpt-transcribe`. A transcription and its extraction share a deadline. Responses requests disable storage. Provider data handling remains subject to the organization's OpenAI settings.

## Verification on 5 December 2026

The release-based integration passed the kit check, strict typecheck, production build, 83 unit tests, all 21 browser scenarios in both Edge and Chrome, and 27 independent offline regression and simulator checks. In a separate live Edge session, the seller created drafts from synthetic WhatsApp text (RM7.50), a PNG receipt (RM7.50) and a WAV voice note (RM6.00). On-demand English guidance and a separate BM explanation returned live selections. No invoice was filed or buyer message sent. These live checks cover synthetic inputs on Windows. WhatsApp exports from a physical iPhone, noisy speech and handwriting variations still need device QA.
