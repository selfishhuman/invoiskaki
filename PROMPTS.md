# InvoisKaki | Codex build tickets

Use [GitHub Issues](https://github.com/selfishhuman/invoiskaki/issues) for live progress. @selfishhuman owns every A–D engineering ticket. The letters identify parts of the app. Q1 and Q2 cover testing and validation. P1 covers pitching and UI research. StickBide and azurekso42 may implement UI changes on separate branches from main. Core logic, live-credit tests and merges stay with selfishhuman. Use a branch only when changing files. Paste the common instruction plus your ticket into Codex.

> Read root AGENTS.md, the merged product spec and docs/contract.md. Check my branch and existing work. Implement only the ticket below in my owned paths. Preserve others' edits. If a dependency is missing, test against its agreed interface and report what remains. Run applicable checks, show evidence against the acceptance criteria and draft a PR summary. Do not publish or merge.

## A1 · Establish the shared app
Branch `a/a1-foundation` · Start first

Scaffold Next.js App Router in this populated repo without replacing instructions or fixtures. Set strict TypeScript, npm lockfile, Tailwind, Zod, Vitest, Node 24, skipTrailingSlashRedirect and scripts dev, test (single run), build and typecheck (next typegen && tsc --noEmit). Choose the PDF dependency for D3. Create contract schemas, money helpers, a fake seller, typed fixture loading and revision-safe .data storage. Implement A-owned base routes, typed feature interfaces and unavailable stubs. Fail closed until validation exists. Document setup and announce the interface handoff.

Done when a clean npm ci works, every fixture creates and reloads a fresh numbered draft, stale updates fail, submission is blocked and all checks pass without a key.

## A2 · Decide readiness with tested rules
Branch `a/a2-rules` · After A1

Implement enrichment, code lookups, pure cited rules, safe fixes and shared readiness per contract. Snapshot issues for each fixture with fixed time. Cover threshold equality and one sen over, regime changes, unknown type, confidence, wrong totals, stale time, bad codes and an address warning. Expose requestFields and route to B and D.

Done when 01 is ready, 02 requests two identifiers, 06 requests one, and 03 changes result under the two regimes. A direct submit with a blocker must fail once D2 lands.

## B1 · Capture and find an order
Branch `b/b1-seller` · Wire after A1

Build the branded installable shell, BM/EN navigation, Home capture, gallery, paste, fixtures, searchable ledger, Rules and menu. Use the supplied mark and theme. Show Demo, cache, counts, seller and regime. Connect fixture creation to review. Use typed clients for unfinished endpoints. Handle empty, loading and unavailable states.

Done when a phone can create 01, find 06 by amount or name, reopen the correct record and switch language without losing state. Verify keyboard and 390px layout.

## B2 · Review, request and submit
Branch `b/b2-review` · After B1, integrate A2, C1/C2 and D1–D3

Build the spec's editable review, issue focus, confirmations, collapsed source and lines, sticky state actions, request history and PDF modal. Wire extraction, validation, fixes, buyer sharing, polling, submission and download. Preserve unsaved edits and ignore stale responses. Show the original receipt in seller review and in the field correction dialog for new photo/PDF captures. Handle 409, 422, unavailable cache and share fallback.

Done when a buyer reply refreshes 06 without retyping its BRN, a stale or blocked draft cannot submit, pending differs from valid and a mock PDF downloads. Check both languages and real phone if available.

## C1 · Make extraction reproducible
Branch `c/c1-extract` · Wire after A1

Implement fixture, pasted text and image extraction using local expected JSON. Index by first 32 SHA-256 hex characters of text: plus trimmed LF text or image: plus raw bytes. Refresh issue time on creation, preserve stated sums and mark derived values. Bound uploads. Never call a model in DEMO_CACHE=1. Unknown input gets a helpful 503.

Done when all six cases replay offline, LF and CRLF agree, 04 flags both uncertain fields, 05 marks its calculated total, and unknown bytes never return another buyer's details.

## C2 · Explain in BM and English
Branch `c/c2-language` · After C1

Implement deterministic templates for every issue, fix and business buyer message. Export helpers for B and D. Include only requested fields, reference, amount and URL. Never auto-send. Optional after core tests, implement server-only Responses extraction with strict nullable input schema, confidence pairs, decimal conversion, literal identifier guards and image identifiers capped at 0.6. Reject invented facts. Optional rephrasing must preserve all issue facts and order. Fall back to templates or exact cache on failure. Use deadlines and synthetic-only cache recording.

Done when every issue works in both languages without a key, 06 asks only for TIN, individuals never receive a business request and malformed model results cannot change readiness.

## D1 · Collect just the missing fields
Branch `d/d1-buyer` · After A1, integrate A2 and C2

Implement scoped request generation, history, expiry, revocation and /f/[token] with the minimal bilingual consent form. Use shared requestFields, C's message helper and atomic revision checks. Mask context, store token digests and recheck on save. Never expose seller routes through a buyer token.

Done when 06 accepts only TIN and preserves BRN, 02 accepts both identifiers, and replay, stale edits, expiry, missing consent and extra fields fail. Test on two clients.

## D2 · Submit to the simulator
Branch `d/d2-mock` · After D1 and A2

Implement the unsigned UBL builder, exact-byte envelope, local submission and details endpoints plus draft submit/status. Revalidate trusted state and snapshot before dispatch. Use separate checks on decoded UBL. Preserve rejection reasons, limits, asynchronous status and duplicate handling. Fail closed on unsupported outbound configuration.

Done when 01 goes from 202 to Mock valid, tampered payloads fail, a duplicate gets 422 with Retry-After and a direct blocked submission gets 409. Include a UBL snapshot and a mixed acceptance test.

## D3 · Produce the shareable demo PDF
Branch `d/d3-pdf` · After D2

Implement the A4 PDF endpoint per spec with repeating headers, accurate tax labels and totals, page numbers and persistent demo markings. Drafts carry DRAFT. Valid exports use frozen data and simulated metadata only. Match the download response to B2.

Done when draft and mock-valid exports open on a phone, a multi-page order has no clipping, totals match UBL and later seller edits do not change a submitted copy.

## A3 · Integrate and rehearse
Branch `a/a3-rehearsal` · After all core tickets

Include [the consolidation queue walkthrough](docs/consolidation-qa.md) for the monthly selection, single simulator document, source locks, ledger filter and frozen PDF. Run the full acceptance matrix from a clean clone in cache mode. Exercise phone and laptop, consent and expiry, unsupported sharing, server-side blocks and PDF accuracy. Record actual results, remaining limitations and exact demo startup steps. Assign regressions to their owners. Freeze features and prepare fresh drafts.

Done when the build and tests pass, core journeys are demonstrated in BM and EN, and the team can repeat the demo without credentials. Report any untested device or flow explicitly.

## Q1 · Mobile and usability QA
Branch `qa/mobile` · @StickBide · Start now

Prepare a phone test checklist from the spec. Once builds arrive, test capture, search, issue focus, keyboard, 390px layout, both languages, native sharing and copy fallback. Run 06 on two devices and verify that the form asks only for TIN. Confirm that returning to the ledger preserves filters. For UI work, follow the presentation-only handoff in docs/team.md and open a PR against main.

Done when the issue records device, browser, commit, pass/fail or untested for each case, and links to reproducible defects and retest results. Share only synthetic, redacted evidence.

## Q2 · Rules and integration QA
Branch `qa/integration` · @azurekso42 · Start now

Prepare expected results for all six fixtures. Once builds arrive, test the exact RM10,000 boundary and one sen over, regime switching, the RM265 versus RM255 discrepancy, expired and replayed links, extra fields, direct blocked submission, duplicates and pending versus valid. Compare the PDF to the frozen payload. For UI work, follow the presentation-only handoff in docs/team.md and open a PR against main.

Done when the issue records the tested commit, expected and observed results, blockers and retests. Confirm every export says Demo and no request reaches a real filing endpoint.

## P1 · Pitch, UI research and demo rehearsal
Branch `pitch/rehearsal` · @GlennLeeWenHan · Start now

Research mobile capture, issue triage and buyer form patterns. Document three recommendations with sources, the problem each solves and a proposed screen change. Share UI recommendations with the UI owners. Use docs/showcase.md for the business story and confirm technical claims with selfishhuman. Own the presentation and prepare a timed three-minute pitch and backup plan. Introduce Puan Aida's problem, show capture with 01, request just the missing TIN in 06, then compare regimes in 03. Explain where AI helps and where deterministic rules decide. Describe mock submission honestly. Coordinate the buyer reply with StickBide and the tested build with azurekso42 and selfishhuman.

Done when the team has the UI research notes, a timed script, synthetic backup screenshots from the working build, a short Q&A and one rehearsed handoff. Mark any unbuilt step as planned.
