# V5.2 bounded recovery policy

V5.2 is a versioned policy alongside frozen V5.1, not a change to the matching engine or an A/B/C interface. It preserves the original profiles, numeric score/topical thresholds, RNG, timing model, 24-action / four-rewrite / 120-second modeled budgets, explicit constraint parser and mandatory charged detail read. It is a lexical software model with uncalibrated behavior assumptions.

## Changes

- Copy topical terms that are already printed in the public prompt, including long terms for a basic-vocabulary profile. This is a copying operation, not new semantic knowledge or an alias table.
- Compare the next public query observation against the policy's own intended rewrite. A mismatch can receive one retry per intention. Every physical rewrite consumes the same action, rewrite and modeled-time budgets. The retry remains subject to the unchanged typing-slip probability; a second slip cannot recursively retry itself.
- Add an explicit service-support gate: at least two distinct service stems are needed when the prompt has two or more; a one-term request needs one. The existing attended-title identity cue can supply identity support, but cannot bypass V5.1's topical, service, constraint, numeric score or paid-detail gates. This is an additional policy evidence rule, not a lowered acceptance threshold.
- Rank qualified attended candidates by service-term coverage before the existing score and position tie-breaks. Incomplete support triggers paid inspection of alternatives. Each query epoch is bounded at the configured scan limit plus three card inspections. A clear result does not automatically require a second read. Candidates that fail the service-support gate cannot be submitted merely because the inspection allowance is exhausted; partial multi-term support can still pass and remains a limitation.

Service stems are a bounded heuristic, not a complete representation of intent. Two shared words can still be insufficient to distinguish real services; wording variants may also be rejected. No claim is made that two matching terms or three extra inspections suffice generally. Budgets, repeated slips, distant targets and missing evidence can still cause failures.

## Evaluation sequence

[The protocol](../../V5-2-EVALUATION-PROTOCOL.md), 30 fresh fixtures and fixed configurations were committed in `ecdc2ebfb3b19276d0686948f4204ba7db9d63a3` before V5.2 implementation. Twelve development cases were used first. Eighteen evaluation cases are executed only after a separate candidate dependency freeze is committed. The same agent authored and implemented both; this is prospective software evaluation, not blind evaluation or independent human evidence. Existing 44 challenge cases, original directory tasks and ten historical sanity cases remain separate reused regressions.

No action-changing policy revision was made after the first development run. That run recovered 276 V5.1 failures out of 2,160 paired development cells with no accepted-to-failed regressions. Verification work corrected cross-language JSON floating-point hash handling by checking exact JSON hashes in an independent Node replay rather than reserializing them with Python. The verifier still checks complete trial/trace/CSV coverage, paid evidence gates, observed controls, charged timing, outcome classification, paired deltas and source hashes. This artifact correction does not alter policy actions or benchmark outcomes.

Every trial's trace and cost ledger is retained in `traces.jsonl.gz`, including successful trials, wrong selections, skips and budget stops. The independent replay imports the frozen adapter, RNG and timing functions; it imports no policy and replays only reported public actions. This is action/observation/cost verification, not an independent implementation of V5.2 reasoning. Source freezes preserve V5.1; only additive V5.2 entries are removed for baseline registry hash comparisons. Actual artifact source hashes include all bytes.

## Run locally with Node 22 or newer

Use a fresh output name for each execution. Development, evaluation and regressions deliberately produce separate reports.

```sh
npm run validate:recovery -- --config configs/validation-recovery-v5-2-development.json --output simulation-runs/recovery-v52-dev-mac-001
python3 tests/verify-recovery.py simulation-runs/recovery-v52-dev-mac-001
npm run validate:recovery -- --config configs/validation-recovery-v5-2-evaluation.json --output simulation-runs/recovery-v52-eval-mac-001
python3 tests/verify-recovery.py simulation-runs/recovery-v52-eval-mac-001
npm run validate:recovery -- --config configs/validation-recovery-v5-2-regression.json --output simulation-runs/recovery-v52-reg-mac-001
python3 tests/verify-recovery.py simulation-runs/recovery-v52-reg-mac-001
npm run investigate -- --config configs/investigation-recovery-v5-2-model.json --output simulation-runs/recovery-v52-directory-mac-001
python3 tests/verify-investigation.py simulation-runs/recovery-v52-directory-mac-001
```

Each folder contains `report.html`. The fresh-case matrix has 5,400 trials per policy (2,160 development and 3,240 evaluation); the 44-case regression matrix has 7,920 per policy. The separate original-directory matrix has 6,480 per policy and its separate sanity suite has 900 per policy. Do not pool these denominators.

The frontend check uses the existing browser harness with two seeds, six profiles and assignment slots 0/7/14: 432 directory trials per policy. Fresh recovery-case validation above is model-only. The browser harness separately runs the historical sanity cases in the model; its report labels this explicitly.

```sh
node tests/constraint-browser.mjs configs/investigation-recovery-v5-2-browser.json simulation-runs/recovery-v52-browser-mac-001
python3 tests/verify-investigation.py simulation-runs/recovery-v52-browser-mac-001
```

CI runs all three split reports, complete independent trace replay, original-directory regressions and the frontend matrix. Read recoveries, regressions, wrong selections, answerable skips, abstentions, extra reads/rewrites, budget stops and modeled costs together. A passing artifact verifier is not proof of improved accuracy, human effectiveness or human completion time.
