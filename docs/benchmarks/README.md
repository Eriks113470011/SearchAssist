# Benchmark guide

All commands below run from the repository root with Node.js 22+ and Python 3. Browser suites additionally need [Playwright and Chromium](../development/SETUP.md#browser-automation).

Use a **new output directory for every run** and chain the matching verifier with `&&`. Runners refuse to overwrite results. Open the report in the same directory you just generated, not an earlier suffix.

## Choose the benchmark that answers your question

| Type | Use it to check | Important distinction |
| --- | --- | --- |
| Fast model simulation | Seeded directory behavior, assignments, profiles, traces, and modeled effort | Does not drive a browser |
| Browser simulation | Real controls, downloads, synthetic recordings, and engine/recorder agreement | Browser latency is automation time |
| Interruption/recovery | Preserved queries, corrections, progress, and active/wall timing across interruption | State/timing checks do not establish search effectiveness |
| Matched investigation | Changes within a paired seed/profile/task cell; optional noise, typing, or interruption controls | Report recoveries and regressions, not only totals |
| Broad challenges | Similar titles, acronyms, misleading summaries, no suitable answer, or multiple suitable answers | Reused challenges are historical regression evidence |
| Constraint/recovery comparison | Which version qualifies/selects/abstains and how much modeled work it uses | Keep development, evaluation, and regression sets separate |
| Residual audit | Why known failures occur, using complete traces and diagnostic controls | A failure-conditioned control is not a new policy or an unbiased improvement estimate |
| Artifact verification | Coverage, hashes, outcomes, pairs, costs, and supported independent replay | Structural validity is separate from policy quality |

## Current V5.4 comparison

V5.4 adds bounded positive-description paraphrase evidence while retaining V5.3, A/B/C, engine, profiles, thresholds, and budgets. Use its isolated entry points; the generic `simulate`/`investigate` commands do not automatically select V5.4.

| Run | Config in `simulator/v5-4/` | Total trials across both policies | Paired comparisons |
| --- | --- | ---: | ---: |
| Development | `development.json` | 8,640 | 4,320 |
| Frozen evaluation replay | `evaluation.json` | 8,640 | 4,320 |
| Historical regressions | `regression.json` | 39,600 | 19,800 |
| Original 32 failure cells | `original-residuals.json` | 64 | 32 |
| Controlled directory model | `directory-model.json` | 12,960 | 6,480 |
| Controlled directory browser | `directory-browser.json` | 864 | 432 |

### Development

```sh
node simulator/v5-4/cli.mjs --config simulator/v5-4/development.json --output simulation-runs/v54-development-001 &&
python3 tests/verify-v54.py simulation-runs/v54-development-001
```

### Frozen evaluation replay

Use a committed, clean tracked checkout. The runner checks preparation ancestry, the committed dependency freeze, and source bytes. A rerun reproduces an existing evaluation; it is not newly unseen material and must not be used to tune the frozen candidate.

```sh
node simulator/v5-4/cli.mjs --config simulator/v5-4/evaluation.json --output simulation-runs/v54-evaluation-001 &&
python3 tests/verify-v54.py simulation-runs/v54-evaluation-001
```

### Historical regressions

The 110 reused authored cases include the two V5.3 paraphrase regressions. They remain separate from the V5.4 evaluation split.

```sh
node simulator/v5-4/cli.mjs --config simulator/v5-4/regression.json --output simulation-runs/v54-regression-001 &&
python3 tests/verify-v54.py simulation-runs/v54-regression-001
```

### Original failure cells

This repeats the original 32 V5.2 residual cells with their original random keys, seeds, profiles, interfaces, and order. Both V5.3 and V5.4 are checked. It is a reused, failure-conditioned diagnostic subset.

```sh
node simulator/v5-4/cli.mjs --config simulator/v5-4/original-residuals.json --output simulation-runs/v54-original32-001 &&
python3 tests/verify-v54.py simulation-runs/v54-original32-001
```

### Controlled directory model

This exercises the existing guided directory tasks separately from the fresh challenge records.

```sh
node simulator/v5-4/cli.mjs --kind directory --config simulator/v5-4/directory-model.json --output simulation-runs/v54-directory-001 &&
python3 tests/verify-investigation-v54.py simulation-runs/v54-directory-001
```

### Controlled directory browser

The browser CLI takes positional config/output arguments and starts its own server:

```sh
node simulator/v5-4/browser-cli.mjs simulator/v5-4/directory-browser.json simulation-runs/v54-browser-001 &&
python3 tests/verify-investigation-v54.py simulation-runs/v54-browser-001
```

The [frozen implementation guide](../V5-4-IMPLEMENTATION.md) and [protocol](../V5-4-PROTOCOL.md) retain the version boundaries, case scope, and source-freeze requirements. The final recorded CI run and archives are [available here](https://github.com/Eriks113470011/SearchAssist/actions/runs/48201087249); download important artifacts before retention expires.

## Generic directory model and browser runs

The generic runner retains its historical V4 default unless the configuration explicitly selects another supported version.

```sh
npm run simulate -- --config configs/simulator-smoke.json --output simulation-runs/model-smoke-001 &&
python3 tests/verify-simulation.py simulation-runs/model-smoke-001

npm run simulate -- --config configs/simulator-profiles.json --output simulation-runs/model-profiles-001 &&
python3 tests/verify-simulation.py simulation-runs/model-profiles-001
```

The smoke config covers one profile, 18 assignments, and 216 tasks. The full-profile config covers six profiles, 108 sessions, and 1,296 tasks.

```sh
npm run simulate:browser -- --config configs/simulator-browser-smoke.json --output simulation-runs/browser-smoke-001 &&
python3 tests/verify-simulation.py simulation-runs/browser-smoke-001
```

Use `configs/simulator-browser-profiles.json` for all profiles/assignments. `configs/simulator-browser-demo.json` provides a visible, modeled-paced demo. The generic browser CLI also supports `--headed` for watching accelerated execution. These options do not apply to the positional V5.4 browser wrapper.

## Interruption and recovery checks

```sh
npm run simulate:browser -- --config configs/simulator-recovery-smoke.json --output simulation-runs/interruption-smoke-001 &&
python3 tests/verify-simulation.py simulation-runs/interruption-smoke-001
```

The smoke run covers three sessions, 36 tasks, and 15 configured interruptions. Use `configs/simulator-recovery-full.json` for 18 sessions, 216 tasks, and 90 interruptions. Native hidden-tab scenarios require headed mode and a display/Xvfb on Linux.

Inspect `interruptions.csv` and the session traces for preserved query/undo/progress state, paused active-time plateaus, advancing wall time, and explicit resumption. See [the historical recovery guide](history/RECOVERY-v1.3.md).

## Older investigations and challenge suites

These remain available for historical reproduction. The referenced guides explain exact matrices and version-specific limitations.

| Suite | Command/config | Verifier | Detail |
| --- | --- | --- | --- |
| Matched investigation smoke | `npm run investigate -- --config configs/investigation-smoke.json --output simulation-runs/investigation-001` | `python3 tests/verify-investigation.py simulation-runs/investigation-001` | [Investigation guide](history/INVESTIGATION-v1.4.md) |
| Broad V3/V4 challenges | `npm run validate:broad -- --config configs/validation-challenges.json --output simulation-runs/broad-001` | `python3 tests/verify-validation.py simulation-runs/broad-001` | [Broad validation](history/BROAD-VALIDATION.md) |
| V4/V5.1 constraints | `npm run validate:constraints -- --config configs/validation-constraints-v5-1.json --output simulation-runs/constraints-v51-001` | `python3 tests/verify-constraints.py simulation-runs/constraints-v51-001` | [V5.1 guide](history/CONSTRAINT-POLICY-V5-1.md) |
| V5.1/V5.2 recovery | `npm run validate:recovery -- --config configs/validation-recovery-v5-2-evaluation.json --output simulation-runs/recovery-v52-eval-001` | `python3 tests/verify-recovery.py simulation-runs/recovery-v52-eval-001` | [V5.2 guide](history/V5-2-RECOVERY.md) |
| V5.2/V5.3 recovery | `npm run validate:recovery-v53 -- --config configs/validation-recovery-v5-3-evaluation.json --output simulation-runs/recovery-v53-eval-001` | `python3 tests/verify-recovery-v5-3.py simulation-runs/recovery-v53-eval-001` | [Frozen V5.3 guide](../V5-3-IMPLEMENTATION.md) |
| V5.1 residual audit | `npm run audit:residuals -- --config configs/residual-audit-v5-1.json --output simulation-runs/residual-v51-001` | `python3 tests/verify-residual-audit.py simulation-runs/residual-v51-001` | [Audit findings](history/RESIDUAL-AUDIT-V5-1.md) |
| V5.2 residual audit | `npm run audit:recovery -- --config configs/recovery-audit-v5-2.json --output simulation-runs/audit-v52-001` | `python3 tests/verify-recovery-audit.py simulation-runs/audit-v52-001` | [Audit findings](history/V5-2-RESIDUAL-AUDIT.md) |

Run each command followed by its verifier with `&&`, using a new suffix each time. The V5.2/V5.3 evaluation suites also require their committed freezes and clean-source conditions. For an already-recorded V5.3 archive with the documented dirty-flag mismatch, use the dedicated [archive-provenance guide](history/V5-3-ARCHIVE-VERIFICATION.md); do not relabel it as a fresh clean run.

See the [configuration catalog](../../configs/README.md) for broader profile/control/browser configs and [historical guide index](history/README.md) for earlier versions.

## Artifacts and interpretation

| Artifact | Purpose |
| --- | --- |
| `report.html` | Human-readable outcomes, work summaries, comparisons, and diagnostic samples |
| `config.json`, `cases.json` where present | Resolved run design and authored cases |
| `outcomes.csv` or trial/session CSVs | Every outcome, including failures and budget stops |
| `comparisons.csv` where present | Matched before/after outcomes and cost/rewrite deltas |
| Complete traces/ledgers, `traces.jsonl.gz` where supported | Actions, attended evidence, and charged work; sampled report rows are not exhaustive |
| `manifest.json` | Payload/source fingerprints, runtime identity, provenance, and output bounds |
| `failure.json` after supported browser failures | Failure context; not a completed benchmark report |

Use the verifier belonging to the runner/schema. For example, V5.4 directory output needs `verify-investigation-v54.py`, not `verify-v54.py`. Keep all payloads and the manifest together. Old archives generally need their recorded source checkout for verification.

For challenge comparisons, keep **correct selection**, **wrong selection**, **answerable skip**, and **correct abstention** separate. A wrong-to-skip transition prevents a false selection but is not successful retrieval. Budget stops remain in the outcome denominator. Directory reports use their historical correct/wrong/skipped vocabulary; an absent-answer challenge's correct abstention should not be folded into directory retrieval counts.

Repeated seeds, profiles, and orders are correlated software scenarios, not independent volunteers. Profiles and operator costs are uncalibrated; browser timing is recorded automation. Human ratings remain unavailable in synthetic runs. Successful artifact verification does not itself establish a better policy or user experience.

## Real-frontend challenge validation (V4 / V5.1)

This isolated harness executes the 44 historical challenge fixtures through actual A/B/C controls and compares each browser execution with a matched model trace. It complements directory-browser checks; it is not a V5.4 comparison.

```sh
node simulator/browser-challenges/challenge-cli.mjs --config configs/validation-challenges-browser.json --output simulation-runs/browser-challenges-001 &&
python3 tests/verify-challenge-browser.py simulation-runs/browser-challenges-001
```

The default covers 1,056 browser trials and 1,056 matched model trials across two profiles. The `validation-challenges-browser-full.json` configuration expands to six profiles (3,168 browser trials). See [the protocol, isolation boundary, differences, and artifacts](history/BROWSER-CHALLENGE-VALIDATION.md).
