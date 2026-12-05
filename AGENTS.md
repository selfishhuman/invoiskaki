# InvoisKaki | Instructions for Codex

Read [the product spec](invoiskaki_product_ux_specification.md), [contract](docs/contract.md) and assigned [ticket](PROMPTS.md) before changes. Work from the repository root. Ignore the local historical bundle if present. Product decisions live in the spec, interfaces in the contract, assignments in GitHub Issues. Keep them consistent in the same PR.

## Working agreement

- @selfishhuman owns core application behavior, live API credit tests and all merges. @StickBide and @azurekso42 may implement presentation-only UI changes on separate branches from current main and open PRs. Preserve the tested invoice, buyer consent, simulation and PDF behavior. QA members also test, validate and report findings. @StickBide handles mobile QA, @azurekso42 handles integration QA and only @GlennLeeWenHan owns pitching and UI research. Use a separate branch per ticket that changes files. Check the current branch and existing changes first. Preserve other work. See [ownership](docs/team.md). Coordinate shared schema, dependency, route or lockfile edits with @selfishhuman before changing them.
- Implement the assigned slice, add tests and report changed paths, checks actually run and any blocked dependency. Leave commits, publishing, merging and customer sharing to explicit requests.
- Before A1, run `node scripts/check.mjs`. After A1 also run `npm run typecheck`, `npm test` and `npm run build` before integration. Keep the fixture path usable without secrets or internet. Never overwrite these instructions during scaffolding.
- Use npm, Next.js App Router, strict TypeScript without any, Tailwind, Zod at every boundary and Vitest. Infer types from schemas. Use async route params, Suspense for dynamic client views where needed, and skipTrailingSlashRedirect for the mock endpoint. Use Node file storage on one persistent local server.
- Keep UI labels, explanations and fixes in BM and English. Use brand/mark.svg and brand/theme.css. One prominent next action, 44px minimum targets, keyboard access, visible focus, no overflow at 390px. Show state in words as well as colour.

## Safety and correctness

AI extracts and explains. Pure rules decide readiness. Never guess identifiers, amounts, industry codes or legal conclusions. Preserve stated totals. Use integer sen. Require a user action for fixes. Inject time into rules. Test every rule with its source section or an explicit demo assumption. Keep unresolved mappings marked TODO(lead).

Only lib/extract and lib/explain may call models, server-side with strict structured output, deadlines and deterministic fallback. No network in cache mode or tests. Never log keys, source images, buyer identifiers or bearer links. Keep private data in ignored .data and secrets in .env.local. Use synthetic fixtures and a trusted demo network. Do not expose seller APIs to the public.

Only the local simulator may receive submissions. No official branding, fake signatures, real verification URLs or automatic messages. Check the latest official material separately before production. Finish the three core journeys before stretch scope.
