# V5.2 evaluation recorded before implementation

The comparator is frozen V5.1. The candidate is a separate V5.2 policy; no V5.1 policy, constraint parser, engine, UI condition, default profile, numeric acceptance threshold, action budget, rewrite budget, timing model or random-number implementation is tuned. Registry additions are permitted only with exact baseline-source normalization and existing frozen outcome checks.

## Questions and fixed matrix

Can copying terms already present in the public prompt improve long-word recovery? Can one bounded correction of an observed query/intention mismatch recover typing errors without disabling configured slips? Can weak service evidence trigger further paid inspection, including alternatives beyond rank two, without forcing extra inspection on clear results?

`simulator/recovery-v5-2-cases.json` contains **30 authored cases: 12 development and 18 evaluation**. Its SHA-256 is `8e7aa7c479c1ff50ee9cfbcb7cfcc9583d1f29eea6b63fdf7d521102e8c1e2ad`. The three configuration files in this commit fix seeds 301–305, all six profiles, A/B/C and original/reversed record order, comparing V5.1/V5.2. That is 180 trials per authored case per policy. The 44 existing constraint/challenge cases are a separate regression split. The complete five-seed directory matrix and ten historical sanity cases are also separate regressions. Repeated seeds and orders are not independent human observations.

Cases include long visible terms, same-prefix typo recovery, weak one/two-word distractors with identical titles, targets at ranks three/four/six/nine, unambiguous single results, multiple valid answers, and unsuitable-only results. Original/reversed ordering intentionally tests stable-sort ties. Natural typing and recognition noise remain enabled. Deterministic mechanism tests may supply explicit random draws, but must be labeled software tests and kept out of benchmark totals.

## Implementation boundary

The candidate receives only the public prompt, starting query, unchanged profile, its own prior intentions and charged attended observations. It must not import records, search, task keys, fixtures, evaluator answers or target IDs. Query copying is not an alias lookup. Every physical rewrite, including a retry, consumes the existing rewrite/action/time budget and remains subject to the same typing-slip model. A correction is limited to one retry per intention; a second slip cannot create a loop.

Retain V5.1's paid-detail and explicit-constraint gates. Additional support must come from attended title/description terms, not rank, a private answer key or an increased score. Inspect a bounded number of alternatives when support is weak or incomplete; document the bound and preserve configured scan limits for ordinary scanning. Do not assume two results suffice. Unsupported or contradictory candidates cannot be submitted merely to reduce skips. Clear results should not incur unconditional additional card/detail reads. All added reads and rewrites must appear in the operator ledger.

## Execution and reporting sequence

1. Commit this suite, configurations and protocol before writing V5.2.
2. Develop using only the development split, declared mechanism tests and historical regressions. Record any development-driven changes.
3. Freeze candidate policy sources and helper dependencies in a separate commit before executing the evaluation split. Do not revise that candidate against evaluation outcomes; a later change needs a new version and new evaluation cases.
4. Run evaluation once for the frozen candidate, retain every outcome and paired transition, then run the full historical regression and directory/sanity matrices. Browser checks exercise the unchanged frontend separately; model results must not be presented as browser or human measurements.
5. Report correct selection, wrong selection, answerable skip, correct abstention, accepted-to-failed regressions, failed-to-accepted recoveries, rewrites, paid reads, budget stops and modeled costs. Show split/family/profile/condition/order breakdowns. Do not require perfect fresh-case accuracy or discard failures to pass structural verification.

This suite is prospectively committed but authored by the same agent that implements the policy. It is not a blind or independently collected evaluation. Existing fixtures, including their historical evaluation labels, are now reused regressions. Diagnostic interventions from PR #18 are motivation, not performance estimates for V5.2.
