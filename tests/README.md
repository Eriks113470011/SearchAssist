# Tests, verification, and replay

Run from the repository root:

```sh
npm run check
npm test
```

Node.js 22+ is required. Unit/model checks need no npm installation; tests that invoke Python verifiers also require Python 3.

## Types of checks

| Files/command | Responsibility |
| --- | --- |
| `*.test.mjs`, `npm test` | Node test suite for search, study state, workspaces, exports, policies, source freezes, and artifact/mutation checks |
| `browser.mjs`, `npm run test:browser` | Real-browser application, import/export, state recovery, and layout checks |
| `local-search.test.mjs` | Local web-search validation, URL normalization, bounded evidence, adapter cleanup/failure handling, and loopback HTTP boundaries |
| `local-search-browser.mjs` | Real Chromium and local-server pipeline with labelled provider HTML fixtures; public-web UI, corrections/Undo, error states, and four responsive widths |
| `frontend-browser.mjs`, `node tests/frontend-browser.mjs` | Product/demo separation (including module requests and saved-study isolation), engine parity, corrections/Undo, filters/preferences, keyboard/dialogs, all views at four viewport widths, and synthetic task pause/resume. Builds `build/` first and saves screenshots under `test-results/frontend/`. Uses the same Playwright/browser setup as the original browser checks. |
| `simulator-browser.mjs`, `recovery-browser.mjs`, `investigation-browser.mjs`, `validation-browser.mjs`, `constraint-browser.mjs` | Version-specific browser runner/investigation checks |
| `verify-*.py` | Independent artifact verification matched to a specific schema/runner |
| `replay-*.mjs` | Supported complete action/observation/cost replay without importing a policy |
| `fixtures/` | Versioned reference sessions, frozen behavior hashes, and residual cell provenance |
| `frozen-source.mjs`, `frozen_source.py`, `archive_provenance.py` | Historical registration normalization and archive/source proof helpers |
| `v54_evidence.py` | Independent reconstruction of V5.4 paraphrase proof |
| `zip-reader.mjs`, `verify-bundles.py` | Review/download bundle ZIP, CRC, hashes, and CSV checks |

## Use the matching verifier

| Generated output | Verifier |
| --- | --- |
| Generic model/browser simulation | `verify-simulation.py` |
| Generic matched investigation | `verify-investigation.py` |
| Broad V3/V4 challenge validation | `verify-validation.py` |
| V5/V5.1 constraints | `verify-constraints.py` |
| V5.1 residual audit | `verify-residual-audit.py` |
| V5.2 comparison / residual audit | `verify-recovery.py` / `verify-recovery-audit.py` |
| V5.3 comparison | `verify-recovery-v5-3.py` |
| Documented V5.3 archive dirty-flag case | `verify-recovery-v5-3-archive.py` with its [archive instructions](../docs/benchmarks/history/V5-3-ARCHIVE-VERIFICATION.md) |
| V5.4 development/evaluation/regression/original32 | `verify-v54.py` |
| V5.4 directory model/browser | `verify-investigation-v54.py` |

See [benchmark command pairs](../docs/benchmarks/README.md) and [browser setup](../docs/development/SETUP.md#browser-automation). A verifier pass establishes the properties it checks, not human effectiveness or an overall policy improvement. Keep failed outcomes and budget stops in reports.

Tests and references keep their existing paths because npm scripts, source freezes, and independent replay import them directly. Do not move a fixture or verifier without understanding those dependencies.

`challenge-validation.test.mjs` checks isolated challenge routing, model-driver equivalence, trace disagreement, and failure/verification guards. `challenge-browser.mjs` runs the Chromium shards and `verify-challenge-browser.py` verifies their complete paired evidence.
