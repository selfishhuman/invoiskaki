# InvoisKaki | Team briefing

[Private repository](https://github.com/selfishhuman/invoiskaki) · [Live tickets](https://github.com/selfishhuman/invoiskaki/issues) · [Codex prompts](../PROMPTS.md) · [Product spec](../invoiskaki_product_ux_specification.md)

We are demonstrating how Puan Aida turns an informal order into a checked invoice, asks for just the missing details and submits to a local simulator. Use synthetic data only. Never describe a simulated result as official validation.

## Your first task

Use the [submission-day roadmap](hackathon-roadmap.md) for today's work, acceptance checks and upload buffer.

| Teammate | Role | Start here |
|---|---|---|
| @selfishhuman | Sole developer and lead | A1, then the remaining app tickets. Review defects, integrate and merge. |
| @StickBide | Mobile and usability QA | Q1. Test capture, seller screens, language, layout and sharing. |
| @azurekso42 | Rules and integration QA | Q2. Test totals, buyer permissions, submission gates and PDF accuracy. |
| @GlennLeeWenHan | Pitch and UI research | P1. Research UI patterns, recommend improvements and own the pitch, demo timing and Q&A. |

Only selfishhuman writes application code, implements fixes and merges changes. StickBide and azurekso42 test the build, validate outcomes and report defects. Glenn alone researches UI patterns and leads the pitch. Record recommendations on P1 for the lead to implement. A–D identify engineering work, all assigned to selfishhuman. The two QA assignments split coverage. Either tester can report any defect. Glenn can begin the pitch from the spec and replace planned examples with tested screenshots during rehearsal.

## Join and start

1. Accept the GitHub invitation while signed in to your own account. Open the live tickets and find your task ID. If assignment is pending, use the owner listed above.
2. To read the briefing and post results, use GitHub directly. For the interactive version, clone the repo or download and extract its ZIP, then open [TEAM.html](../TEAM.html) locally. Expand a ticket to copy its Codex prompt.
3. To work on files, run `git clone https://github.com/selfishhuman/invoiskaki.git` and open the cloned folder in Codex. Use a new chat per ticket. Include the issue number and latest decisions.
4. With Node 24, run `node scripts/check.mjs` for the build kit. Once A1 lands, run `npm ci`, optionally copy demo-settings.example to an ignored .env.local, then run `npm run dev`. Cache mode needs no key. Never share credentials.

## How work moves

**GitHub Issues** holds assignments, progress and evidence. Comment when starting, link dependencies when blocked and close after verification. Use WhatsApp for urgent issue links. Keep all decisions in the issue.

**Development order** — A1 foundation → A2 rules → C1 cached extraction → B1 capture → C2 templates → D1 buyer link → D2 mock → D3 PDF → B2 complete review and wiring → A3 rehearsal. Build the review screen incrementally as endpoints land. Defer optional live AI and QR if time is tight.

**File changes** — start with a clean working tree. Use the branch printed on your ticket. For example:

```sh
git switch main
git pull --ff-only
git switch -c qa/mobile
```

Stage only your changes, inspect the diff, commit and run `git push -u origin HEAD`. Open a pull request against main and link the issue. Ask the relevant tester to review. Only selfishhuman merges. Never force push main.

**QA report** — include ticket ID, commit, device/browser, language, fixture, steps, expected result, observed result, severity and redacted evidence. Mark anything untested. Open a separate issue for each reproducible defect and link it back. Retest fixes on the new commit. Keep bearer links, personal data and secrets out of reports.

## Rehearsal · Malaysia time

Keep the planned 15:30 MYT feature freeze if applicable. Use one trusted local server in cache mode. Set APP_BASE_URL to a reachable address and test the second phone. Keep a second browser and synthetic screenshots ready.

1. Glenn introduces the seller and captures the RM890 corporate lunch.
2. Glenn opens Ahmad Catering. StickBide supplies only the missing TIN from a second device. Glenn shows the simulated result and marked PDF.
3. Glenn compares the RM12,400 wedding under both regimes and explains the distinction between extraction and rules.
4. azurekso42 verifies the results against the tested build. selfishhuman operates the server and handles technical questions.

Rehearse in BM and English. Agree on the exact commit and outstanding limitations before presenting.
