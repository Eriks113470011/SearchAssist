# SearchAssist

SearchAssist is a local HCI research prototype for forgiving, transparent directory search. It combines approximate matching, visible match reasons, and editable corrections over 48 synthetic directory entries.

The repository contains the static browser application, guided study/review workspace, and reproducible model and browser benchmarks. The application version is **1.5**; the latest frozen behavior policy is **V5.4**. These are separate version numbers. Generic simulation commands retain their historical defaults; use the V5.4 entry points for the final comparison.

## Start the application

From the repository root:

```sh
python3 -m http.server 8080 --directory dist
```

Open [http://localhost:8080](http://localhost:8080). The frontend needs no build, npm installation, database, or API key. Serve it over HTTP rather than opening the HTML file directly.

For development and benchmarking, use **Node.js 22+** and **Python 3**:

```sh
node --version
npm run check
npm test
```

Browser automation additionally needs Playwright and Chrome/Chromium. See [setup and troubleshooting](docs/development/SETUP.md).

## What the system does

| Interface | Search behavior | Interaction |
| --- | --- | --- |
| **A — Exact** | Normalized literal phrase containment | Baseline result list |
| **B — Fuzzy** | A plus spelling, prefixes, reordered/partial words, and curated aliases/synonyms | Approximate results without C's explanations |
| **C — SearchAssist** | The same engine and ranking as B | Match reasons, evidence highlights, editable corrections, apply/undo, and approximate-result controls |

Exact matching normalizes case, accents, punctuation, and whitespace; it is containment, not whole-record equality. Approximate results require at least half the query tokens to match. Scores are ranking heuristics, not confidence probabilities. The engine uses bounded rules and curated relationships, with no LLM or semantic embedding service.

The guided workflow supports local task recording, pause/resume, export/restore, balanced assignments, batch review, coverage, paired summaries, and review bundles. See [study and workspace workflows](docs/workflows/STUDY-WORKSPACE.md).

## Repository structure

| Location | Purpose | Starting points |
| --- | --- | --- |
| [`dist/`](dist/) | Handwritten frontend source and deployable static app | `index.html`, `app.mjs`, `engine.mjs`, `study.mjs` |
| [`simulator/`](simulator/README.md) | Policies, public adapters, model/browser runners, reports, and audits | `runner.mjs`, `policy.mjs`, `model-adapter.mjs`, `browser-runner.mjs` |
| [`simulator/v5-4/`](simulator/v5-4/) | Isolated final comparison, positive paraphrase evidence, cases, configs, and source freeze | `cli.mjs`, `policy.mjs`, `evidence.mjs`, `validation.mjs` |
| [`configs/`](configs/README.md) | Generic and historical benchmark configurations | Config catalog |
| [`tests/`](tests/README.md) | Node tests, browser checks, independent verification/replay, and reference fixtures | `*.test.mjs`, `verify-*.py`, `replay-*.mjs` |
| [`scripts/`](scripts/) | Syntax checks and synthetic review-workspace fixtures | `check-simulator.mjs`, `generate-qa-fixtures.mjs` |
| [`docs/`](docs/README.md) | Development, benchmarks, research, workflows, and release history | Documentation index |
| [CI workflow](.github/workflows/test.yml) | Automated checks and benchmark artifact uploads | Job definitions |

Despite its name, `dist/` contains editable source, not disposable generated output. [The architecture guide](docs/development/ARCHITECTURE.md) explains each subsystem and the policy/adapter/evaluator boundaries.

## Benchmark types

| Type | What it checks | Entry point |
| --- | --- | --- |
| Fast model simulation | Directory tasks across seeds, profiles, and assignments | `npm run simulate` |
| Browser simulation | Actual DOM controls and application recordings | `npm run simulate:browser` |
| Interruption/recovery | Pause, navigation, visibility, reload, and synthetic restore | Browser runner with `simulator-recovery-*.json` |
| Matched investigation | Policy transitions and noise, typing, or interruption controls | `npm run investigate` |
| Broad challenges | Similar titles, acronym collisions, misleading descriptions, absent/multiple answers | `npm run validate:broad` |
| Constraint/recovery validation | Versioned selection gates and recovery on authored cases | V5/V5.1, V5.2, V5.3, and V5.4 runners |
| Residual audits | Reproduce prior failures and inspect diagnostic controls | `npm run audit:residuals`, `npm run audit:recovery` |
| Artifact verification | Coverage, outcomes, pairs, hashes, and supported action/cost replay | Matching `tests/verify-*.py` |

### Quick model smoke check

```sh
npm run simulate -- --config configs/simulator-smoke.json --output simulation-runs/smoke-001 &&
python3 tests/verify-simulation.py simulation-runs/smoke-001
```

### Current V5.4 development comparison

```sh
node simulator/v5-4/cli.mjs --config simulator/v5-4/development.json --output simulation-runs/v54-development-001 &&
python3 tests/verify-v54.py simulation-runs/v54-development-001
```

Open `report.html` inside the output directory after verification succeeds. Use a new run name each time; existing results are never overwritten.

The [benchmark guide](docs/benchmarks/README.md) includes all V5.4 development, evaluation, historical regression, original-failure, directory-model, and browser commands, plus older suites and their verifiers.

## Documentation

- [Architecture and code map](docs/development/ARCHITECTURE.md)
- [Setup and troubleshooting](docs/development/SETUP.md)
- [Benchmark commands, artifacts, and interpretation](docs/benchmarks/README.md)
- [Study recording, workspace, and export workflows](docs/workflows/STUDY-WORKSPACE.md)
- [Formative survey and design rationale](docs/research/RESEARCH.md)
- [Manual acceptance checks](docs/testing/ACCEPTANCE-v1.0.md)
- [Release history](docs/archive/releases/README.md)
- [Complete documentation index](docs/README.md)

## Evidence and reproducibility

The 26-response survey informed design. Policy results are **synthetic and uncalibrated**; browser timing measures automation, while modeled timing uses hypothetical operator costs. Benchmarks do not establish participant effectiveness, trust, usability, or accessibility improvements. Keep synthetic outputs separate from participant recordings.

The backend is frozen at V5.4. Runtime files, configs, fixtures, and a few documents retain established paths because freezes and verifiers depend on their bytes or locations. Movable documentation is grouped without changing those dependencies or policy behavior. Read [the preservation rules](docs/development/ARCHITECTURE.md#frozen-paths-and-repository-organization) before moving benchmark code.

Generated `simulation-runs/`, `test-results/`, `qa-fixtures/`, and `node_modules/` are ignored. Raw survey workbooks and participant data are not distributed in the repository. Retain benchmark archives and manifests outside Git when recording a result.
