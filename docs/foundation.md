# A1 | Run and test the shared app

Use Node 24 and npm. From the project root run `npm ci`, then `npm run dev`. Open [the local app](http://127.0.0.1:3000). If that port is occupied, use the URL printed by Next. No environment file, external API key or separate database server is needed. After installation the demo works without network services. Keep it on a trusted machine and use synthetic data only.

## Try a draft

1. Select a sample and create a draft. Note the new invoice number. The saved issue time comes from the server. The year uses Malaysia time.
2. Change the buyer name, save, return to All orders and reopen the draft. Restart the server and check that it persists.
3. Open the same draft in two tabs. Save in one and try to save in the other. The second save must be rejected. Reopen to see the current version.
4. Switch EN/BM. Reopen the handwritten sample and confirm its stated RM265 survives unchanged. The mismatch warning comes with A2.

## Interface handoff

- GET /api/fixtures returns manifest entries with draft and derivedFields. POST those last two properties to /api/drafts for a new record (201). GET /api/drafts returns newest-first summaries. GET /api/drafts/{id} returns the full record.
- PUT /api/drafts/{id} takes revision, draft and confirmed. Confirmations map a field path to its checked value. A changed value loses confirmation. A stale revision returns 409. Reload and reconcile before retrying.
- GET /api/seller returns the synthetic seller. PATCH takes a nonempty subset of profile fields. A supplied address must be complete.
- Send JSON. Errors use {error:{code,message}}. Invalid input returns 400, missing drafts 404 and unsupported content types 415. Responses disable caching.
- At the A1 baseline, validation, extraction, explanations, buyer requests, buyer forms, status, PDF and both mock endpoints return 503. No invoice leaves the server. Drafts stay undecided. On the A2 branch see the [validation guide](validation.md). See [contract](contract.md) and [tickets](../PROMPTS.md).
- Shared schemas live in lib/schemas.ts and lib/fixture-schema.ts. Use lib/money.ts for integer sen. D3 will use pdf-lib. It is installed for the later PDF work.
- Node's built-in SQLite stores the profile, sequences and drafts under ignored .data/invoiskaki.sqlite. A write transaction covers the revision check and update. Set INVOISKAKI_DATA_DIR to a separate private directory for isolated runs. Keep a single persistent local server. Do not publish seller routes without authentication.

## Checks and review

Run `node scripts/check.mjs`, `npm run typecheck`, `npm test` and `npm run build`. Tests use temporary databases. Stop the dev server before rebuilding. For a production-mode local check, run `npm start` after building.

**Review summary** — A1 adds the local Next.js foundation, typed contracts, fixture and seller endpoints, revision-safe draft storage and a bilingual sample screen. QA can test persistence, language and competing edits now. Record any untested devices. The seller workflow, rules, extraction, buyer links and document pipeline remain separate tickets.
