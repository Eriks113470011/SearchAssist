# Architecture and code map

SearchAssist has a static browser application and a separate Node-based simulation/evaluation system. There is no application database or web API server. Python can serve static files and independently verify benchmark artifacts.

## Top-level responsibilities

| Directory | Responsibility |
| --- | --- |
| `dist/` | Editable frontend source and static hosting root |
| `simulator/` | Shared/historical policies, public adapters, seeded execution, reporting, and audits |
| `simulator/v5-4/` | Isolated final policy and V5.3/V5.4 comparison |
| `configs/` | Existing versioned run configurations; V5.4-specific configs live beside its implementation |
| `tests/` | Automated tests, browser checks, independent verifiers/replayers, and reference fixtures |
| `scripts/` | Syntax checks and synthetic review-workspace fixtures |
| `docs/` | Working guides, research evidence, historical benchmarks, and releases |

Despite its name, `dist/` contains handwritten source. Static hosting configuration and benchmark imports use it directly; it is not disposable generated output.

## Frontend: search and rendering

| File in `dist/` | Responsibility |
| --- | --- |
| `index.html` | Application shell, navigation, and accessible controls |
| `styles.css` | Responsive layout, focus states, and evidence highlighting |
| `app.mjs` | Page composition, search events, result rendering, corrections, detail dialogs, and guided task UI |
| `engine.mjs` | Normalization, spelling distance, matching/ranking, and explanations derived from match evidence |
| `data.mjs` | Synthetic directory and curated alias/synonym relationships |

The UI calls `search()` with a query and options. The engine returns records with a match kind, deterministic score, coverage, and field evidence. Rendering uses that evidence for labels and highlights. A uses literal containment; B and C share the approximate engine and ranking. C adds the explanation/recovery interface.

A match reason explains retrieval; it does not certify that a result satisfies the requested service or property. There are no network calls for semantic inference.

## Frontend: study state and review

| File/group in `dist/` | Responsibility |
| --- | --- |
| `study.mjs` | Task sets, condition orders, session state, events, timing, pause/resume, restoration, and trial exports |
| `simulation-session.mjs` | Synthetic-browser provenance and separation from ordinary recordings |
| `workspace.mjs` | Balanced assignments, batch validation, inclusion decisions, duplicates, and aggregation |
| `workspace-view.mjs` | Facilitator workspace rendering and local file controls |
| `review-project.mjs` | Versioned workspace files and restoration validation |
| `paired.mjs` | Matched condition comparisons and paired CSVs |
| `ratings.mjs` | Submitted rating distributions and matched directions, separate from drafts |
| `coverage.mjs` | Planned/recorded assignments and coverage exports |
| `study-summary.mjs` | Aggregate HTML/JSON reports and printable layout |
| `review-bundle.mjs`, `zip.mjs` | Review bundles, manifests, bounded ZIP output, and integrity hashes |

Guided sessions use browser `sessionStorage` and explicit local downloads. Workspace review state is separate from the current guided session. There is no automatic recording upload. [The workflow guide](../workflows/STUDY-WORKSPACE.md) describes restoration, privacy, and export limits.

## Benchmark execution and information boundaries

1. A CLI validates a versioned config and reserves a new output path.
2. A runner resolves the seed, behavior profile, task, interface, and assignment/order.
3. A policy receives the public prompt and adapter observations; card/explanation/detail text is acquired through explicit reads.
4. The adapter executes actions against the matching engine or actual DOM controls. The timing model records configured costs.
5. After a terminal choice, the evaluator checks acceptable IDs. These IDs are not policy inputs.
6. Reporting saves outcomes, comparisons, complete traces/ledgers where supported, configs, and source/payload manifests. A matching verifier checks the archive.

| Shared module/group in `simulator/` | Responsibility |
| --- | --- |
| `config.mjs`, `browser-config.mjs` | Profiles, limits, timing, and config validation |
| `runner.mjs`, `browser-runner.mjs` | Fast model or actual-browser execution |
| `model-adapter.mjs`, `browser-adapter.mjs` | Public observations/actions and real engine/DOM operations |
| `policy.mjs`, `policy-v*.mjs` | Shared factory/registry and preserved version-specific decision logic |
| `text.mjs`, `relevance.mjs`, `recovery*.mjs`, `constraints*.mjs` | Text processing, topical support, query recovery, and qualification checks |
| `random.mjs`, `timing.mjs` | Keyed randomness and operator-cost accounting |
| `native-browser.mjs`, `browser-server.mjs`, `browser-downloads.mjs` | Browser lifecycle, temporary serving, and downloaded recordings |
| `browser-interruptions.mjs` | Controlled pause/navigation/visibility/reload/restore |
| `validation*.mjs`, `investigate.mjs`, `constraint-validation.mjs` | Challenge matrices, matched comparisons, and classification |
| `residual-*.mjs`, `recovery-audit*.mjs` | Historical failure reproduction and diagnostic controls |
| `artifacts.mjs`, `report.mjs`, `*-report.mjs` | Output bounds, source identity, reports, CSV/JSON, and failure artifacts |

Model time is hypothetical operator cost. Browser time measures automation. Profiles are declared settings rather than validated participant groups. Neither output is measured human task time.

## V5.4 implementation

| File in `simulator/v5-4/` | Responsibility |
| --- | --- |
| `policy.mjs` | Selection/recovery loop preserving V5.3 gates and budgets |
| `evidence.mjs` | Finite positive paraphrase rules, same-clause object anchors, and descriptive proof |
| `factory.mjs`, `config.mjs` | Local V5.3/V5.4 registration and config |
| `runner.mjs`, `browser-runner.mjs` | Local runners preserving frozen shared boundaries |
| `validation.mjs` | Case loading, factorial comparisons, pairs, and source/preparation checks |
| `investigate.mjs` | Controlled-directory comparisons with complete traces |
| `cli.mjs`, `browser-cli.mjs`, `report.mjs` | Entrypoints and artifact writing |
| `cases.json`, `plan.json`, `preparation.json`, `freeze.json` | Authored cases, evaluation plan, pre-implementation provenance, and source freeze |
| `development.json`, `evaluation.json`, `regression.json` | Separate development, frozen evaluation, and reused historical matrices |
| `original-residuals.json`, `directory-model.json`, `directory-browser.json` | Original failure cells and model/browser integration matrices |

This subdirectory avoids changing the shared registry and frozen baseline. V5.4 recognizes bounded descriptive expressions, not general semantics. Its evidence gate belongs to the simulated behavior policy, not an automatic frontend submission feature.

## Where to start a change

| Task | Read first |
| --- | --- |
| Frontend layout or controls | `dist/index.html`, `dist/styles.css`, `dist/app.mjs` |
| Understand matching/reasons | `dist/engine.mjs`, `tests/search.test.mjs` |
| Study timing or restore | `dist/study.mjs`, `tests/study.test.mjs` |
| Review/import/export | `dist/workspace*.mjs`, `dist/review-*.mjs`, corresponding tests |
| Reproduce a benchmark | [Benchmark guide](../benchmarks/README.md), its config, and matching verifier |
| Inspect a policy failure | Archive outcomes, comparisons, complete traces, and source manifest |

## Frozen paths and repository organization

The backend is frozen at V5.4. Runtime code, benchmark configs, fixtures, `package.json`, freeze/preparation manifests, and required protocol/reference paths stay in place. Moving one can break relative imports, source collection, direct reads, or committed-source verification even when the intended behavior appears unchanged. Redirects and symlinks are not interchangeable with frozen Git file bytes.

Movable documentation is grouped into `development/`, `benchmarks/`, `research/`, `workflows/`, `testing/`, and `archive/releases/`. [The documentation index](../README.md#documents-retained-at-their-original-paths) identifies retained documentation paths. Historical archives should be verified against their recorded checkout; this cleanup does not rewrite their manifests.

If future frontend edits intentionally change frozen dependencies, preserve the recorded checkout for replay rather than silently regenerating an old freeze to accept new source.
