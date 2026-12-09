# Browser execution of the frozen V4 / V5.1 challenge suite

This milestone checks whether the frozen policies behave consistently when their public evidence comes from the shipped frontend. It adds test infrastructure, not another policy version. The engine, A/B/C controls, profiles, thresholds, timing distributions and action/time budgets remain unchanged from main `8f0d9c2d5f8f9744b55dac426c716cbbf7460d44`.

All 44 cases are reused authored regression fixtures. These runs are not fresh held-out validation, independent population observations, or human usability measurements. Differences must remain visible even when they make V5.1 look worse.

## Run locally

Use the repository's Node 22 or newer environment and install its pinned dependencies:

```sh
npm install --no-package-lock --ignore-scripts
npx playwright install chromium
npm run check
npm test
node simulator/browser-challenges/challenge-cli.mjs --config configs/validation-challenges-browser.json --output simulation-runs/browser-challenges-001
python3 tests/verify-challenge-browser.py simulation-runs/browser-challenges-001
open simulation-runs/browser-challenges-001/report.html
```

Use a new output name for each run. Existing reports are never overwritten. On a machine with a suitable installed Chromium, `SEARCHASSIST_CHROMIUM_PATH` can select its executable, as in the existing browser runner. These commands do not merge or publish anything.

| Configuration | Cases | Seeds | Profiles | Conditions | Record orders | Browser trials | Matched model trials |
| --- | ---: | --- | --- | --- | --- | ---: | ---: |
| `validation-challenges-browser.json` | 44 | 201 | careful scanner, first result chooser | A/B/C | original/reversed | 1,056 | 1,056 |
| `validation-challenges-browser-full.json` | 44 | 201 | all six | A/B/C | original/reversed | 3,168 | 3,168 |

Both configurations compare V4 and V5.1. The extended run can take substantially longer. CI shards the first configuration by profile: 528 browser trials per job. The six-profile option is available locally; a green CI run does not imply that its additional four profiles ran in Chromium.

To repeat another seed, copy a configuration and replace its `seeds` array. A batch is limited to 4,000 browser trials, 30 minutes, 128 MiB of retained uncompressed evidence, and 64 MiB of saved artifacts. Run larger matrices as separate batches; never pool repeated fixtures as independent people. An exceeded limit or runtime failure fails the command and preserves an explicitly incomplete diagnostic report when possible.

## Isolation and evaluator boundary

Each browser trial uses a fresh Playwright context with service workers blocked and requests restricted to the owned localhost server. Attempted external asset origins (such as the shipped Google Fonts stylesheet) remain blocked and are logged in the browser trace metadata; a blocked asset request does not itself fail retrieval. Two responses are replaced within that context: `data.mjs` exports only allowlisted public records, and the task declaration in `study.mjs` supplies the public prompt/query. All other modules and shipped controls are unchanged. No production file or ordinary server behavior is edited.

The policy receives opaque handles and the public evidence it explicitly attends. Acceptable-answer arrays, rationale and evaluator metadata are never included in injected modules or passed to the policy. Record IDs are ordinary public record identifiers; their membership in the acceptable set stays outside the browser. Answers are classified externally after terminal execution.

The existing guided task workflow requires a target field, so each test-only placeholder task has `target: null`. Only its first task is executed. The automatically started second task is paused solely to expose the existing JSON Export control. Its work is not counted as a challenge trial. Legacy recorder `success`, `incorrectFinalSelection` and `incorrectResultOpens` fields use the null placeholder and **are not evaluation results**. The external evaluator reconciles selected ID, query edits, result opens, condition, completion events and recorded timing against actual controls, then applies the acceptable-answer set. Raw recordings are retained for audit.

The original V5.1 dependency freeze is checked using the established exact removal of additive V5.2/V5.3 registry entries. Other policy/dependency bytes and the frontend hashes are not normalized. A new frontend freeze also hashes every shipped `dist` asset. The isolated driver must exactly reproduce the frozen model runner's action/evidence traces, ledgers, costs and stopping behavior; this is checked over all 44 cases, six profiles, A/B/C, both orders and seeds 201/202. Every real browser trial also checks its matched instrumented model against the frozen model before executing in Chromium.

## Matched inputs and interpretation

Randomness uses the existing constraint-validation keys: master seed, `['constraint-validation', profile, caseId]`, `[caseId]`, and the existing decision/timing subkeys. Policy version, runner and record order are omitted so paired inputs share the same draws. Pacing is disabled and interruption injection is out of scope for this milestone.

`report.html` separates:

- Outcome counts by runner/policy and challenge family: correct selection, wrong selection, answerable skip, correct abstention.
- Matched V4 → V5.1 policy transitions within each runner.
- Model/browser outcome, selected-record, termination, trace and modeled-cost agreement.
- Recorded browser active/wall milliseconds, separately from hypothetical modeled operator milliseconds. Instrumentation and screenshots can add automation overhead. Neither is human time.

A trace mismatch is not automatically a failed retrieval. The comparison checks acquisition, each planned step, its executed action trace (including actual returned attended text and post-action evidence), and its charged ledger entry in execution order. It reports `plannedStepsMatch`, `executedTraceMatch` and `ledgerMatch` independently, so an early observation difference cannot conceal a later execution/cost difference. Overall `traceMatch` requires all three plus matching terminal results. The report retains the first difference in observation, decision, attended evidence, policy evidence, executed trace or modeled cost. Browser-visible evidence may differ from the model representation; the harness does not rewrite it to force agreement. The first observed difference is a diagnostic lead, not a proven cause. Outcome and selection mismatches must be inspected in both complete traces before changing the system.

## Artifacts and failure handling

- `outcomes.csv`: every model/browser terminal result in the configured matrix.
- `runner-comparisons.csv`: one model/browser pair per browser trial.
- `policy-comparisons.csv`: V4/V5.1 pairs within each runner.
- `traces.jsonl.gz`: every trial's observations, previews, decisions, attended text, ledgers, traces and raw app recording.
- `validation.json`: complete summary, all comparisons, evaluator cases and diagnostic samples.
- `screenshots/`: first differing trial per case/policy. Planned differences are captured before the action; actual execution differences are captured immediately after the action. Differences first detected after terminal execution are labeled accordingly. Samples are neither random nor exhaustive; every difference still retains its own trace.
- `manifest.json`: resolved config hash, runtime/browser versions, source file hashes and hashes/lengths for all payloads, including PNGs and compressed traces.

Every runtime failure is explicit and stops the batch; it cannot silently disappear from denominators. Partial output has `status: failed`, the failing matrix cell, completed counts and available failure evidence/screenshot. `failedEvidence.browser` retains completed trace entries, observations and charged costs; `pendingAction` identifies the action/stage in flight and any result returned before failure. A pending action may have unknown side effects and is not silently counted as completed or charged. The HTML failure section and `validation.json` preserve this history. Partial output cannot pass the independent verifier. A new output name is required to retry. A launch failure can have no browser screenshot.

The Python verifier independently checks source freezes, fixture identity, exact Cartesian coverage without duplicate cells, classification, V5.1 paid-detail/constraint gates, recording reconciliation, trace/cost accounting, first-difference classification, paired transitions, summary counts, CSV counts, screenshot sampling, and every artifact hash. Every expected cell must have exactly one trace and one runner comparison, and their metadata/trial IDs must match both runner rows and the app recording. Unit fixtures deliberately inject disagreements, duplicate evidence, mismatched IDs and execution failures to exercise rejection and diagnostic persistence, including when payload hashes are refreshed. Those are labeled unit fixtures, not real browser results.

After reviewing browser parity, use remaining disagreements to decide whether to fix a model representation, adapter, or actual policy. Freeze new requirements/cases before any further policy tuning. Remaining A skips and older spelling/distractor failures remain separate follow-up work.

## Integration with current main

The harness lives in `simulator/browser-challenges/` to preserve the complete V5.3/V5.4 source lists. Existing frozen package scripts stay unchanged; use the direct Node command above. The shipped frontend and frozen policies remain unchanged.
