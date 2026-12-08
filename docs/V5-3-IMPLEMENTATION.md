# V5.3 distinguishing evidence and recovery

Preparation commit: `6c92ab21c00c0b2cc18f9dc890119dcd1d96791d` (PR #21).
The original prospective protocol, all 36 fixtures, three plans and preparation manifest are unchanged. This implementation is developed on the 12 development fixtures and existing regressions only. Neither policy has been executed on the 24 new evaluation fixtures during implementation.

## Behavior hypotheses

- Preserve every V5.1 constraint and numeric topical/acceptance threshold. Opened details must be read and rechecked before submission.
- A two-word partial match no longer suffices for a three-concept service request. Use charged card/detail text and attended titles to check service coverage. The existing exact starting-query title / title-initials cue is retained as alternate identity evidence, subject to every original constraint/description gate. It is not established by rewritten queries and is not proof of semantic equivalence. A separate explanation read does not fill missing service terms; inline public metadata/explanations in details remain a limitation of this lexical rule. Continue inspecting or reformulate when a distinguishing concept is missing.
- This is a bounded lexical rule, not a semantic parser. Generic provision/request verbs (such as serving or providing) are excluded from the service-concept set. Complete literal coverage or the existing starting-query identity cue qualifies; one omitted literal term is also permitted when three distinct service terms are supported. This explicit allowance preserves some paraphrases while remaining capable of false positives and false abstentions. No fixture-specific synonym dictionary is added.
- Inspect at most the profile's existing scan limit plus five cards per epoch, within the unchanged global action/time limits. Complete evidence can proceed immediately. Repeated identical unsupported card descriptions favor a prompt-based refinement instead of paying to inspect more copies.
- Recovery proposals prioritize goal terms absent from paid observations. Different attended titles can also be tried, even when they add no goal terms; no unseen engine result or target rank is queried. Uniform titles do not get an automatic recovery attempt. This heuristic can miss useful uniform titles and can still try a useless diverse title.
- Normalize query history to avoid equivalent rewrites; retain the V5.2 single paid correction attempt after an observed typing mismatch. Corrections may also mistype.
- A modal-cost estimate based on the public prompt, paid reads and own issued actions encourages recovery before budget pressure. It has no access to actual timing draws or unread action previews, and does not guarantee avoiding budget stops. The unchanged runner charges every executed action and retains all stops.

V5.2 production logic, adapters, matching engine, timing, budgets and all old freeze files are unchanged. Only config/policy registration entries are additive. Exact normalization of those entries permits historical hash checks; actual artifact hashes still cover raw bytes. Mutation tests check that unrelated source edits fail the old freezes.

## Development revisions

The initial candidate excluded title words from service coverage. Historical directory/sanity tests exposed valid services whose titles supply a concept absent from their descriptions. Before fresh evaluation, this was corrected to count paid titles while retaining explicit coverage checks and all existing description/constraint gates. Historical acronym and cafe controls also exposed the need to retain the established starting-query identity cue and distinguish generic provision verbs from service concepts. These are declared heuristics, not an added synonym dictionary. The development split has been used for implementation checks; its outcomes are development results, not independent validation.

## Run after the candidate is committed

Use Node 22 or newer. Use new output directories and `&&` so an aborted run is not mistaken for a verified report.

```sh
npm run check && npm test
npm run validate:recovery-v53 -- --config configs/validation-recovery-v5-3-development.json --output simulation-runs/recovery-v53-dev-mac-001 && python3 tests/verify-recovery-v5-3.py simulation-runs/recovery-v53-dev-mac-001
npm run validate:recovery-v53 -- --config configs/validation-recovery-v5-3-evaluation.json --output simulation-runs/recovery-v53-eval-mac-001 && python3 tests/verify-recovery-v5-3.py simulation-runs/recovery-v53-eval-mac-001
npm run validate:recovery-v53 -- --config configs/validation-recovery-v5-3-regression.json --output simulation-runs/recovery-v53-regression-mac-001 && python3 tests/verify-recovery-v5-3.py simulation-runs/recovery-v53-regression-mac-001
npm run investigate -- --config configs/investigation-recovery-v5-3-model.json --output simulation-runs/recovery-v53-directory-mac-001 && python3 tests/verify-investigation.py simulation-runs/recovery-v53-directory-mac-001
node tests/constraint-browser.mjs configs/investigation-recovery-v5-3-browser.json simulation-runs/recovery-v53-browser-mac-001 && python3 tests/verify-investigation.py simulation-runs/recovery-v53-browser-mac-001
```

The evaluation runner refuses uncommitted/dirty candidate sources and requires the preparation commit in its ancestry. The source freeze covers the candidate and runner dependencies. CI runs development, historical challenge/directory regressions and browser directory checks; it deliberately does not execute the fresh evaluation split. Full trace/ledger archives, outcomes, paired transitions, family/profile/condition tables and reading/rewrite/cost summaries are retained. Python checks coverage, outcomes, gates, pairs and artifacts; a separate Node replay imports no policy and independently replays public actions and timing charges.

Fresh evaluation is 4,320 trials per policy (24 fixtures, 5 seeds, 6 profiles, 3 conditions, 2 orders); development is 2,160 and reused regressions are 13,320 per policy. Workload pairs remain correlated repetitions within their original splits. Directory/browser matrices remain separate under original seeds/assignments. Do not revise the candidate against fresh evaluation outcomes: any action-changing successor needs a new version and new evaluation material. These authored, uncalibrated software scenarios establish no human effectiveness or task time.
