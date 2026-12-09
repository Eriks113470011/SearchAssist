# Frozen V5.1 residual audit

The five-seed, six-profile directory baseline reproduces **6,414 accepted selections and 66 skips out of 6,480 trials**. All 66 skips occur in A. The separate ten-case historical sanity suite reproduces **880 accepted outcomes and 20 wrong selections out of 900 trials**. All 86 residual cells now have complete baseline traces/ledgers and three matched diagnostic controls.

This is an investigation of reused authored fixtures and hypothetical behavior profiles. It changes no policy, engine, threshold, budget or A/B/C interface. Main baseline: `8f0d9c2d5f8f9744b55dac426c716cbbf7460d44`. Every V5.1 dependency remains byte-for-byte identical to its existing freeze. The audit is independent of the browser-challenge infrastructure in PR #17.

| Residual group | Count | Trace evidence | Matched diagnostic check |
| --- | ---: | --- | --- |
| MIT task, basic-vocabulary profiles | 60 | Starting `MIT` returns unrelated substring matches; the only planned rewrite is `focused`, which returns no target. | Broad vocabulary retrieves/selects the target in all 60 matched replays. |
| Typing slips in calendar/email/city recovery | 6 | An intended retrieving query is transposed, but the intended form is already remembered as tried and is not retried. | Disabling typing slips recovers all six; disabling recognition noise recovers none. |
| Swimming-pool hours sanity case | 5 | After `swiming pool` → `swimming`, A ranks Swimming Classes first. It passes the topical and description gates using only `swimming`. | Inspecting two candidates recovers all five; removing typing/recognition noise does not. |
| Emergency-plumbing sanity case | 15 | Computer Repairs is ranked first and passes using only `repairs`; the plumbing result is rank two and never inspected. | Inspecting two candidates recovers all 15; removing typing/recognition noise does not. |

## 1. The 60 MIT skips are a recovery-queue limitation

Thirty failures occur in `first-result-chooser` and thirty in `limited-vocabulary`, across five seeds and the six A assignment cells per profile. Both profiles use the declared `basic` vocabulary setting. The public prompt is:

> Find the Massachusetts institution focused on engineering and technology.

The frozen `recoveryQueries` helper retains basic-vocabulary topic words only when their length is at most eight. This removes `massachusetts`, `institution`, `engineering` and `technology`, leaving only `focused`. A has no curated-alias matching, and its literal search is substring-based: the initial `MIT` can match words such as “permit” and “submit” in unrelated entries. The policy rejects those entries using attended evidence, then exhausts its one-element rewrite queue. These trials terminate by agent skip, not a time/action budget stop.

Post-terminal engine probes confirm that public prompt terms such as `massachusetts`, `engineering` and `technology` can return the target under the same exact engine. A diagnostic replay changing only `vocabulary` to `broad` accepts all 60 targets. Changing only typing error rate or recognition noise to zero accepts none of these 60.

This does not justify adding fuzzy matching or curated aliases to A: those would alter the experimental baseline. It identifies a limitation of the model's word-length vocabulary heuristic. Copying a specific term already visible in the public prompt is a possible future recovery design to test; no term dictionary or answer IDs should be hard-coded from these cases.

## 2. Six otherwise retrieving rewrites are lost after typing slips

The remaining A skips are **one calendar, four email and one New York City task**. Frozen policy code remembers the intended rewrite before applying its configured transposition, then also remembers the typed form. It consequently does not revisit the correctly intended form.

For the calendar example (seed 201, first-result-chooser, assignment slot 14, task 5), the issued sequence is:

`calender` → `calnedar` → `changing` → `veent` → `changing event` → skip.

The intended first rewrite was `calendar`; `event` was also transposed later. The public query plan, exact typed strings and slip flags are reconstructed from the frozen queue and the same keyed random draws, then checked against the actual baseline trace. Offline exact-engine probes record whether each unissued intended form would return an acceptable result. Setting only `typingErrorRate: 0` recovers all six matched failures. Recognition noise alone has no effect on their outcomes.

The 60 MIT cases plus these six cases account for every directory residual. This is a model mechanism, not an estimate of how often people notice or correct typing errors.

## 3. The 20 sanity failures are weak-topic acceptance

All 20 occur in the first-result profile. Five concern swimming-pool opening hours in A; fifteen concern emergency plumbing repairs across A/B/C. The acceptable result is rank two and is never attended before a wrong submission.

The incorrect swimming candidate has topical overlap **1/4 = 0.25**, matching only `swimming`. The incorrect repairs candidate has overlap **1/3**, matching only `repairs`. Both exceed the fixed topical gate of 0.25. The first-result profile has threshold 0.15 and first-rank boost 0.12. The description service check accepts any one matching service term, while these prompts generate no recognized location/timing/eligibility/availability requirements. A charged detail read occurs, but the details still pass the same weak lexical checks, so the policy submits.

Removing recognition noise does not fix these failures. A diagnostic profile change from `scanLimit: 1` to `scanLimit: 2` fixes all 20 matched failures: the more specific second result is attended and selected. This establishes neither that every query needs two reads nor that two candidates are enough generally. It also changes the hypothetical behavior profile, so it is not a tested improvement to the frozen production policy.

## Diagnostic-control totals

Controls are run **only on baseline failures**, not all successful baseline trials. They use the same policy implementation, engine, conditions, budgets, seed and assignment keys. Only the named profile property changes. Paths, later keyed draws and modeled costs can change; these are descriptive software interventions, not isolated human causal effects or net performance estimates.

| Suite | Control | Baseline failures | Accepted after control | Still wrong | Still skipped |
| --- | --- | ---: | ---: | ---: | ---: |
| Directory | No typing errors | 66 | 6 | 0 | 60 |
| Directory | No recognition noise | 66 | 0 | 0 | 66 |
| Directory | Broad vocabulary | 66 | 65 | 0 | 1 |
| Sanity | No typing errors | 20 | 0 | 20 | 0 |
| Sanity | No recognition noise | 20 | 0 | 20 | 0 |
| Sanity | Inspect two candidates | 20 | 20 | 0 | 0 |

The broad-vocabulary control also recovers the calendar and four email cases; the NYC case remains skipped. Controls overlap and must not be added together as independent improvements.

## Browser cross-check and its boundary

The single A skip in the established two-seed, six-profile browser matrix is the same calendar cell. The archived CI app recording matches the model replay's starting/final query, all four query edits, condition, selected ID, skip flag, target, and zero result opens. The retained reference comes from [CI run 48056856947](https://github.com/Eriks113470011/SearchAssist/actions/runs/48056856947), artifact `16166193237`; its ZIP digest, every payload hash, and frozen policy/engine dependency hashes were checked before extracting this synthetic reference.

This audit does **not** rerun Chromium or claim to reconstruct browser read traces that the archived app recorder did not export. The original browser matrix remains 432 trials per policy. Its one residual is cross-checked against the recorded query events; diagnostic controls here execute in the model. Recorded browser milliseconds are automation measurements, separate from hypothetical operator costs.

## Reproduce and inspect

With Node 22 or newer, from the repository root:

```sh
npm run audit:residuals -- --config configs/residual-audit-v5-1.json --output simulation-runs/residual-v5-1-001
python3 tests/verify-residual-audit.py simulation-runs/residual-v5-1-001
open simulation-runs/residual-v5-1-001/report.html
```

Use a fresh output name. The report retains all 7,380 baseline outcomes, every one of the 86 residuals, all 258 diagnostic controls, every issued-query replay and attended read, and all residual/control traces and charged ledgers. Prompt-term and intended-query probes are explicitly offline diagnostics. Evaluator IDs are never fed back into a policy decision. The JSON summary in `docs/RESIDUAL-AUDIT-V5-1.json` provides the reproducible full-matrix reference counts.

The independent verifier checks source freezes, exact baseline/failure/control/trace coverage, classification, trace hashes and ledgers, paid-detail gates, single-property control definitions, actual rewrite plans, replay rankings through the unchanged engine, summary counts, and the archived browser reference. Tests also deliberately duplicate trace evidence and corrupt ranking claims with refreshed artifact hashes to ensure those errors are rejected.

## Decision before another policy version

Keep V5.1 and A/B/C frozen. Before tuning a successor, author and commit fresh cases for long prompt terms, mistyped recovery with retry limits, weak shared words with target ranks beyond two, clear one-result queries, and multiple valid answers. Then test bounded self-correction and evidence-based alternative inspection without passing evaluator answers to the policy. Preserve all current suites as regressions and report both added reading/control costs and any accepted-to-failed transitions.
