# Submission plan · Saturday 5 December 2026

All times are Malaysia time. The team's 5 h 38 min countdown at 10:51 puts the estimated close at **16:29**. Glenn checks the organizer's portal now for the actual cutoff, required links/files, access rules and who can submit. Record any correction on the pitch ticket. **Target upload by 16:15. Freeze features at 15:30.**

## One path the judges can follow

Glenn captures fixture 01 (RM890), shows that fixture 06 already has a business registration number and asks only for the TIN. StickBide replies as the buyer. Glenn shows the seller's refreshed check, local simulated result and watermarked PDF. Fixture 03 (RM12,400) explains why changing the seller regime changes the route. Use only fresh synthetic drafts. Never describe the simulated result as an official filing.

| MYT | Lead delivers | Evidence or fallback |
|---|---|---|
| 10:51–11:15 | C2. Publish BM and English rule explanations and targeted message templates. | QA toggles language on 06. Amount, reason and readiness must stay the same. |
| 11:15–12:15 | D1. Create a time-limited buyer link and consent form. Add the minimum seller controls for 06 on B2 as dependencies land. | Two browsers on the same trusted demo server. Only TIN is requested. Confirm an expired or reused link cannot update the draft. |
| 12:15–13:15 | D2. Submit a freshly checked draft to the local simulator. Wire the status into seller review. | 01 goes from pending to Mock valid. A blocked or duplicate submission cannot be presented as valid. |
| 13:15–14:00 | D3. Export the simulated invoice and wire the download into B2. | QA opens the PDF, compares the amounts with the frozen submission and checks the demo marking on every page. |
| 14:00–14:45 | Finish B2 review, fixes and confirmations. Retest 06 after the buyer replies and 03 in both regimes. | End-to-end seller and buyer journey on one commit. Use download or copy when native sharing is unavailable. |
| 14:45–15:30 | A3. Integrate reviewed changes, test from a clean checkout in cache mode and fix demo blockers only. | QA records exact commit and device. Lead records startup steps and identifies the last working build. |
| 15:30–16:00 | Freeze. Rehearse the three-minute pitch twice on the submission build. | Glenn captures synthetic backup evidence from tested screens. Use a second browser if phone connectivity fails. |
| 16:00–16:15 | Submit the tested build and materials required by the portal. | Lead owns delivery, Glenn owns deck and pitch. Confirm links open with judge-equivalent access and save the submission receipt. |
| 16:15–16:29 | Reserved for upload, permission or portal problems. | Verify the receipt or confirmation page. No scheduled feature work. |

## What everyone does now

- **@selfishhuman** owns all development, integration, fixes and merges. Publish one testable change at a time. Hand QA a branch, commit and observable pass condition. Advance the next dependency while QA validates the previous one.
- **@StickBide** runs [mobile QA #11](https://github.com/selfishhuman/invoiskaki/issues/11). Start with capture, language switching and ledger return at 390px. Then test the two-device handoff, consent, keyboard and PDF download. Report physical-device checks separately from browser emulation.
- **@azurekso42** runs [integration QA #12](https://github.com/selfishhuman/invoiskaki/issues/12). Check fixtures 01, 06 and 03 first, both regimes at RM10,000.00 and RM10,000.01, then expiry/replay, blocked submit and PDF totals as each feature lands.
- **@GlennLeeWenHan** alone owns [pitch and UI research #13](https://github.com/selfishhuman/invoiskaki/issues/13). Check the submission portal and judge access now. Time the narrative, note any screen that confuses the audience and prepare backup visuals from the tested build. Coordinate the handoff with StickBide.

The private GitHub repository is the team workspace. Report pass, fail or untested on the QA issues with commit, device, language, expected and observed result. Use separate issues for reproducible defects and link them to their PR. Keep buyer links, identifiers and credentials out of reports. The laptop's localhost is for that laptop alone. Keep seller APIs private.

**If we slip:** Keep the missing-TIN round trip, local submit and marked PDF ahead of UI polish. Defer live AI, QR and stretch features. If a flow still fails at freeze, demonstrate the last verified portion, label the limitation, and use only evidence from an actual successful run. The lead confirms the submitted revision and Glenn pitches only what QA has seen.
