# Verify an existing V5.3 evaluation archive

The original runner's evaluation gate checks clean **tracked** sources, while its report writer's `workingTreeDirty` flag includes unrelated **untracked** files. The original verifier requires the latter flag to be false. An evaluation can therefore finish with the correct committed sources and fail verification when unrelated untracked files are present.

A development-only reproduction confirmed that one unrelated untracked text file is sufficient to produce this mismatch. The exact cause in a specific local archive is established by checking its manifest and committed sources; the flag alone does not identify changed files.

This repair adds a separate read-only archive verifier. It leaves the original V5.3 policy, runner, verifier, dependency freeze, evaluation fixtures, budgets, recorded manifest and traces unchanged. It does not tune or rerun V5.3 after seeing evaluation outcomes.

The archive verifier retains all original payload, coverage, gate, outcome, paired-comparison, summary and independent action/cost replay checks. For evaluation, it additionally pins the original dependency freeze, checks preparation ancestry, and compares every recorded/frozen source hash against the recorded Git commit. A true or unknown general dirty flag is accepted only if this stronger source-content proof succeeds. The original flag is printed and preserved; it is not rewritten or asserted to mean “untracked files only.” Uncommitted input bytes, missing commit history, a shortened/changed freeze, duplicate/unsafe source paths or an inconsistent recorded source manifest still fail verification.

From the repository root, after fetching this repair:

```sh
python3 tests/verify-recovery-v5-3-archive.py simulation-runs/recovery-v53-eval-mac-001
```

Keep the original `recovery-v53-eval-mac-001` directory. This command verifies the existing 8,640-trial archive and prints regressions grouped by case, family and transition. If it fails, retain the archive and share the error; do not edit the manifest or rerun the evaluation to erase the failed provenance check.

The 360 reported regressions must remain visible. Zero wrong selections does not establish complete retrieval: an answerable skip remains a failure. These results are synthetic, uncalibrated repetitions of authored cases, not human observations. An action-changing successor to V5.3 requires a new version and fresh evaluation material.
