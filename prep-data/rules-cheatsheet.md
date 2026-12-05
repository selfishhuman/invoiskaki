# InvoisKaki | Supplied demo assumptions

Historical bundle notes, unverified for current legal use. See [the engineering contract](../docs/contract.md) for what the simulator implements. Do not infer eligibility or deadlines for real sellers.

| # | Rule | Cite |
|---|---|---|
| F1 | Turnover below RM3M is exempt, unless a related, holding or JV company is at RM3M or more | FAQ Q98, Q99, Q103 |
| F3 | Relaxation for RM5–25M ended 31 Dec 2025; for up to RM5M it runs to 31 Dec 2027 | SG v4.9 §16.1 |
| F4 | In relaxation: may consolidate everything incl. > RM10k; any description text; may decline an individual e-invoice | SG v4.9 §16.2 |
| F5 | Outside relaxation: no single transaction > RM10,000 consolidated; no §3.7 activity consolidated | SG v4.9 §3.6.2, §3.7.2, Table 3.6 |
| F6 | Consolidated e-invoice is monthly, within 7 calendar days after month-end | SG v4.9 §3.6.2 |
| F7 | Individual with only MyKad/MyPR → TIN EI00000000010 + ID no; a missing TIN is not an error for individuals; "General Public" uses the same TIN | section TBC |
| F8 | 45 classification codes; 022 Others; 004 consolidated | SDK code table |
| F9 | Tax types 01–06 and E; not SST-registered → 06 | SDK code table |
| F10 | MSIC is the seller's code, set once in the profile, never per line, never guessed by AI | section TBC |
| F11 | Submit API limits; 202 shape; statuses Submitted/Valid/Invalid/Cancelled; issuance within 72 hours of submission | MyInvois SDK |
| F12 | Mock only; base URL swappable via config | n/a |
