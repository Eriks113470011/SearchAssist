# Investigating the 32 remaining V5.2 failures

The audit reproduces every row of the original **6,480-trial V5.1/V5.2 evaluation grid** from main commit `5ec4ddfd128e6064a331e05edaf094e95e9134a6`. V5.2's 3,240 rows retain **2,848 correct selections, 30 wrong selections, two answerable skips and 360 correct abstentions**. This is a diagnostic milestone; no production policy, parser, engine, interface, profile, score threshold, timing model or budget changes. There is no V5.3 implementation.

All 32 residuals concern two reused authored cases, repeated across seeds/profiles/conditions. They are not 32 independent problems or people. The source archive was checked against its GitHub ZIP digest, every payload and source hash, complete trial/trace coverage and independent public-action/cost replay before extracting the compact reference. Source: [main CI run 48105050295](https://github.com/Eriks113470011/SearchAssist/actions/runs/48105050295), artifact `16185764281`. The committed reference retains provenance, whole-grid row digests and every residual cell's trace digest.

## 1. Thirty botanical selections accept partial service evidence

The public goal is **“Find botanical specimen preservation.”** All failures occur in original record order: 15 for `first-result-chooser`, 15 for `limited-vocabulary`, across five seeds and A/B/C. An incorrect candidate supports `botanical` and `preservation`, but lacks `specimen`. Its paid details pass the unchanged explicit constraint checks and V5.2's two-stem service gate. The correct result is ranked sixth.

The first-result profile inspects four cards (scanLimit 1 plus the three-card allowance); limited vocabulary inspects five (2 plus 3). Both terminate before attending the target. This is not a failure to retrieve it into the engine's result list: post-terminal replay confirms that it was returned. It is a partial-evidence acceptance combined with an inspection boundary.

| Failure-conditioned control | Trials | Correct selection | Wrong selection | Answerable skip |
| --- | ---: | ---: | ---: | ---: |
| Baseline V5.2 | 30 | 0 | 30 | 0 |
| Require complete service evidence, then abstain | 30 | 0 | 0 | 30 |
| Change only scanLimit by +2 | 30 | 30 | 0 | 0 |
| Complete evidence and scanLimit +2 | 30 | 30 | 0 | 0 |

The guard tests V5.2's existing `recoverySupport.complete` flag (which also permits an original-query identity cue); none of these 30 wrong selections has that cue. The complete-evidence guard is deliberately narrow: it vetoes the proposed submission, pays to close the dialog, then pays to skip. It does not secretly continue searching or count abstention as successful retrieval. Stronger rejection alone is insufficient to recover these answerable tasks.

The scan control changes only the declared profile property `scanLimit`. That property changes ordinary scanning as well as the overall inspection ceiling. Here the charged traces show six card inspections and successful target selection in every matched replay. It adds about **6.69 seconds of modeled cost per failed cell on average**. It does not establish that six reads are sufficient generally or that this profile change preserves successful baseline behavior.

## 2. Two time stops follow a redundant result-list rewrite

The goal is **“Find mineral density measurement.”** These residuals are the careful-scanner profile in C, original order, seeds 303 and 304. The initial query `measurement` returns the correct result at rank nine; the profile attends the first eight cards. It then tries an attended title, `Measurement Request`, which introduces no additional literal goal terms. Offline engine replay confirms the same nine result IDs in the same order. The policy reads the same first eight again.

Only afterward does it copy `mineral` from the public prompt, attend the correct result, read its explanation, open and read its details. The next action is a qualified submission, but the full submit decision/click cost would exceed the unchanged 120,000-ms modeled budget.

| Seed | Elapsed before submit | Proposed submit cost | Projected total | Shortfall |
| --- | ---: | ---: | ---: | ---: |
| 303 | 118,804 ms | 2,314 ms | 121,118 ms | 1,118 ms |
| 304 | 119,786 ms | 2,344 ms | 122,130 ms | 2,130 ms |

The proposed cost is independently recomputed and **not charged in the baseline ledger**. These trials have already found and inspected the answer; they fail at the final budget boundary, not at the explicit constraint gate.

| Failure-conditioned control | Correct selections | Mean modeled active time | Mean change from baseline |
| --- | ---: | ---: | ---: |
| Baseline V5.2 | 0 / 2 | 119.30 s | — |
| Time budget +5 seconds only | 2 / 2 | 121.62 s | +2.33 s |
| Replace uninformative title rewrite only | 2 / 2 | 74.66 s | −44.64 s |
| Rewrite replacement and time +5 seconds | 2 / 2 | 74.66 s | −44.64 s |

The query intervention sees only the public prompt, observed query, policy's own proposed action and existing keyed draws. When an attended-title rewrite preserves the same set of literal goal terms, it substitutes the first unissued public-prompt query that changes that set. It does not inspect search scores, record IDs, target ranks or evaluator answers. Configured typing slips remain enabled and physical rewrites are charged normally. The two observed replacements are `mineral`.

This is an action intervention: the original policy has already advanced its intention state before the replacement is applied, and that state is left intact. This limitation is recorded explicitly. It is not a complete alternative query planner. The unchanged-budget recovery identifies a useful design hypothesis; it does not validate a successor policy or justify increasing the production time limit.

## What is verified

A new diagnostic harness first reproduces every residual's exact baseline action sequence and cost ledger, checking against both the frozen production runner and the archived reference. All 32 baseline/control groups retain their traces, charged ledgers, post-terminal query replays, attended evidence and any blocked-action proposal. There are **32 baseline traces and 96 control traces**.

The two control groups form separate 2×2 comparisons: completeness × inspection for the 30 wrong selections, and query replacement × time allowance for the two skips. Combined controls are not additional independent recoveries. Controls are executed only on baseline failures: **no control has been evaluated on successful baseline cells**, so net gains and regression rates for a modified policy are unknown. Action changes can change later keyed draws and costs; these are model interventions, not human causal effects.

The independent verifier checks all source/payload hashes and the unchanged V5.2 dependency freeze, the complete 6,480-cell matrix and 32-cell residual set, all 128 trace cells, exact control definitions, classifications, pair deltas, paid submission evidence, budget proposals, ledger components, and CSVs. A separate replayer imports no policy or intervention driver; it checks public actions, observed text, timing charges, replacement-query eligibility and post-terminal engine replays. Negative tests duplicate trace evidence and alter a blocked submit cost while refreshing artifact hashes, and require rejection.

## Reproduce

Use Node 22 or newer and a fresh output folder:

```sh
npm run audit:recovery -- --config configs/recovery-audit-v5-2.json --output simulation-runs/recovery-audit-v52-mac-001
python3 tests/verify-recovery-audit.py simulation-runs/recovery-audit-v52-mac-001
open simulation-runs/recovery-audit-v52-mac-001/report.html
```

The archived ZIP is not needed at runtime. Its compact, pinned reference is committed, and the full original matrix is re-executed. `baseline.csv` retains all 6,480 terminal rows; `failures.csv` retains all 32 residuals; `controls.csv` retains all 96 diagnostic comparisons; `traces.jsonl.gz` retains all 128 residual/control traces. The JSON companion to this document retains the reproducible summary and two budget shortfalls.

## Decision before another policy version

Keep V5.2 and all existing suites frozen. Before implementing V5.3, commit fresh cases that test missing discriminating concepts, partial two-term overlaps, legitimate paraphrases and multiple valid answers, targets beyond fixed scan ceilings, redundant title rewrites, and work required near the budget boundary. These cases need to test both false acceptance and over-rejection.

A future candidate should test whether incomplete distinguishing evidence should trigger a better prompt-based query or bounded alternative inspection, and whether uninformative title rewrites can be avoided while preserving coherent query memory and typo retry behavior. Consider remaining completion work before spending most of a budget on repeated reads. Do not automatically require every literal word, always read six results, waive submit costs, or enlarge the production budget based only on these 32 cells. Evaluate the entire fresh matrix and all historical regressions, including added reads/costs, before promoting another version.
