<img src="brand/mark.svg" width="68" alt="InvoisKaki chat receipt">

# InvoisKaki

**From WhatsApp order to invoice, with the missing details checked.**

A mobile web demo for Malaysian sellers. Capture an order, check the draft, ask the buyer for just what is missing, then submit to a local simulator.

## Start here

Build and rehearse from `main`. See [Glenn’s showcase and Q&A](docs/showcase.md) and the [UI branch handoff](docs/team.md#ui-work-from-main).

[Live WhatsApp text, receipt photos and voice notes](docs/live-capture.md) are available in this development checkout. All six offline samples remain available.

**Integrated rehearsal build.** Follow the [A3 runbook](docs/rehearsal.md) for the three pitch journeys in English or BM. This build includes the B2 receipt editor, buyer-language and mobile tap-target fixes, and [rejected-invoice correction and retry](docs/rejected-retry.md).

For the handwritten receipt, follow the [fixture 04 seller correction walkthrough](docs/seller-corrections.md). Compare the written RM265.00 against the calculated RM255.00, then explicitly confirm or cancel the correction.

**D2 is ready for QA.** Follow the [simulator walkthrough and remaining features](docs/simulator-qa.md) to submit the RM890 lunch or complete the [buyer consent flow](docs/buyer-qa.md) on fixture 06 first. Both now go from Submitted to Mock valid in the local simulator. The [D3 PDF walkthrough](docs/pdf-qa.md) covers draft preview, frozen exports and manual sharing. See the [team roadmap](docs/hackathon-roadmap.md) for submission checkpoints.

**B1 is ready for local testing.** Use the [seller app and mobile QA guide](docs/seller.md) to test capture, ledger search and installation. With Node 24, run `npm ci` and `npm run dev`, then open [InvoisKaki](http://127.0.0.1:3000). Choose a sample, paste original sample text or upload the original receipt. See the [offline extraction QA guide](docs/extraction.md). Create, rename and reopen drafts in English or BM. No key is required. Saved drafts now show deterministic checks. Ready individual invoices can be submitted to the local simulator. See the [A2 QA guide](docs/validation.md). See the [setup and API handoff](docs/foundation.md).

1. **[Read the team briefing](docs/team.md)** for assignments. For interactive copy buttons, clone the repo or download its ZIP, extract it and open [TEAM.html](TEAM.html) in a browser.
2. Use this folder as the Git and Codex project root. Run `node scripts/check.mjs` with Node 24. The kit needs no packages or keys.
3. Each person opens their own clone in Codex. Use GitHub Issues for assignments, pull requests for review and WhatsApp for urgent coordination. Keep decisions on the issue.
4. Find your [GitHub issue](https://github.com/selfishhuman/invoiskaki/issues) and use the matching [Codex prompt](PROMPTS.md). QA and pitch preparation can start immediately.

| Teammate | Role | Start here |
|---|---|---|
| @selfishhuman | Technical lead and merge owner | A1, then the remaining app tickets. Review defects, integrate and merge. |
| @StickBide | Mobile and usability QA | Q1. Test capture, seller screens, language, layout and sharing. |
| @azurekso42 | Rules and integration QA | Q2. Test totals, buyer permissions, submission gates and PDF accuracy. |
| @GlennLeeWenHan | Pitch and UI research | P1. Research UI patterns, recommend improvements and own the pitch, demo timing and Q&A. |

## Decisions that travel with every clone

- [Product and UX](invoiskaki_product_ux_specification.md) defines the screens, brand, acceptance cases and decisions from both inputs.
- [Codex instructions](AGENTS.md) and [engineering contract](docs/contract.md) define boundaries and handoffs.
- [Build tickets](PROMPTS.md) include acceptance tests. GitHub Issues holds live assignments and progress.
- [Demo inputs](fixtures/manifest.json) and [reference data](prep-data/README.md) are local. Use synthetic data only.

Keep the **Demo** label on screen and on exports. No government filing, tax advice, official signature or real customer messaging is part of this build.

The original local inputs are preserved under `InvoisKaki-codex-bundle/`, excluded from distribution. Open the root project, where the merged instructions live. Regenerate the offline briefing after editing tickets with `node scripts/brief.mjs`.
