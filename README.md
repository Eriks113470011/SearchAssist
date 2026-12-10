# SearchAssist

SearchAssist is a local public-web search application with visible match reasons and editable corrections. The local Node server retrieves Google results through SearchApi; SearchAssist annotates their titles and snippets with the existing matching and bounded requirement/paraphrase rules. A SearchApi key and internet connection are required for live results.

The separate professor/research interface retains the original 48-entry synthetic directory and reproducible model/browser benchmarks. Frozen behavior policies end at **V5.4**; those benchmark outcomes do not establish accuracy on arbitrary live web searches.

## Run locally

Use **Node.js 22.13+**. Open a terminal in the repository root (the folder containing `package.json`).

### 1. Create your local configuration file

GitHub intentionally does not include `.env.local`, because it contains a private API key. Create it from the included template:

```sh
cp local/env.example .env.local
```

Run this copy command only for initial setup; it replaces an existing `.env.local`. On macOS, open the new file in TextEdit:

```sh
open -e .env.local
```

Alternatively, open `.env.local` in your code editor. Replace the blank value with the SearchApi key supplied privately by the project author, then save the file:

```dotenv
SEARCHAPI_API_KEY=PASTE_YOUR_SEARCHAPI_KEY_HERE
```

Replace the placeholder with the actual key; do not leave the placeholder text. The filename must be exactly **`.env.local`**, including the leading dot, with no `.txt` extension. Save it beside `package.json`, not inside `local/`. This is a plain-text file; if creating it manually in TextEdit, choose **Format → Make Plain Text** before saving. Finder may hide files whose names start with a dot; press **Command+Shift+.** to reveal them.

### 2. Start the application

```sh
node scripts/start-local.mjs
```

Open **http://127.0.0.1:8080** for the search-only product or **http://127.0.0.1:8080/demo/** for the professor interface. Keep the terminal running; press Ctrl+C to stop. The live-search product needs Node only; Chromium is used for automated browser tests, not live retrieval.

The startup script loads `.env.local` automatically; no additional configuration command is needed. After changing the key, stop the server with Ctrl+C and run the startup command again. If live search reports a missing key, check the filename, location, and saved value, then restart the server. Never paste the key into terminal output or screenshots shared for troubleshooting.

**Professor handoff:** share the repository link and these setup instructions, then provide the key privately. Never commit a key or include `.env.local` in a submission archive. The file is ignored by Git and never served to the browser. The controlled research demo and model benchmarks work without a live-search key. See the [local setup guide](docs/development/LOCAL-WEB-SEARCH.md) for further details.

Searches run only on explicit submit/example/correction actions. Typing, inspecting explanations, and changing display settings do not send searches. Changing the time filter waits for Search. Each submitted search may consume quota; requests are never automatically retried. This remains a local application, not a hosted deployment.

## Research demo and benchmark access

Select **Research & benchmarks** in the app header, or open **http://127.0.0.1:8080/research/**. This course-project hub links to the A/B/C demo, survey rationale, recorder/workspace, local reports and terminal benchmark commands. The page does not run shell commands or call SearchApi.

At startup, the build publishes only `report.html` from direct run folders under `simulation-runs/` into the local report browser. Restart the app after generating reports. New clones have no run archives; generate a report or retrieve your own CI artifacts first. Full manifests, CSVs and traces remain in the original run folders. Only use reports from trusted project runs; participant recordings are not published.

## Saved searches and loading feedback

A loading bar and elapsed wait time appear while a search runs, with a Cancel search button. The bar is indeterminate because SearchApi does not report a completion percentage; reduced-motion preferences are respected.

Successful searches (including empty results) are saved automatically in **`data/search-history.sqlite`**. Repeating the same query and time filter reopens its saved snapshot without another API request, even after restarting the server. Open **Saved searches** to filter history, reopen results, delete one search, or clear all. The results show the original retrieval date. **Refresh live results** explicitly makes a new API request; a failed refresh keeps the saved snapshot.

The database stays on this computer and is excluded from Git and served frontend files. Anyone using this local app can see its saved searches. There are no accounts or device synchronization. Snapshots have no automatic expiry; use Refresh when current information matters. The professor starts with an empty database unless they create their own searches.

## Help and recovery

Select **Help** in the header for searchable, task-focused instructions. Editing a query or changing a filter keeps the last completed results visible; a notice identifies which search is still displayed. **Restore displayed search** restores its query and filter without searching. A failed refresh keeps previous results and offers contextual recovery actions.

Live spelling suggestions also use repeated, unambiguous nearby words in returned titles and descriptions. They are optional hints, not guaranteed corrections. They do not alter your query, reorder results, or request another search until Apply. Older saved snapshots can derive a hint from their stored text without refreshing.

Deleting one saved search offers **Undo deletion** for five minutes while the server remains running. Undo preserves any newer saved version. **Clear all** asks for confirmation and cannot be undone. The deleted snapshot is retained temporarily in server memory for Undo, not in another persistent database table.

See the [usability review and task checks](docs/development/USABILITY-REVIEW.md) for how these changes address the HCI heuristics.

## Navigation and display preferences

Browser **Back and Forward** reopen completed saved searches from the local database without requesting new live results. Reloading a saved-search address does the same. Addresses contain only a saved row ID, not your query or a result snapshot. Deleted entries show an explanation instead of triggering another search. Only successfully saved searches create navigation entries.

The **Match reasons** display setting is remembered in this browser; no queries or results are placed in browser storage. The introduction becomes compact after results arrive, leaving more room for results. Returning to the initial page restores the introduction.

Arrow keys supplement Tab: Left/Right move between visible controls; on buttons and links, Up/Down also move backward/forward in page order. Text fields retain normal caret movement until the start/end, dropdown Up/Down retain option selection, and open dialogs keep navigation inside. Enter/Space activate buttons; arrows never activate actions. Keyboard focus, dialogs, live status announcements, reduced motion and 200% enlargement have deterministic browser checks. These checks do not constitute a complete accessibility-conformance audit or a human usability study.

For the unchanged archived benchmark interface only:

```sh
python3 -m http.server 8081 --directory dist
```

For checks:

```sh
npm run check
npm test
node tests/local-search-browser.mjs
```

Python 3 is needed for benchmark artifact verification. Browser automation uses the pinned Playwright dependency. See [setup and troubleshooting](docs/development/SETUP.md).

## What the system does

The following conditions belong to the separate research demo, not the end-user web product.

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
| [`frontend/`](frontend/) | Public-web product UI and separate research-demo layout | `index.html`, `search.mjs`, `styles.css`, `enhancements.mjs`, `demo/index.html` |
| [`local/`](local/) | Loopback HTTP server, SearchApi adapter, live-result normalization and evidence | `server.mjs`, `searchapi.mjs`, `results.mjs` |
| `build/` (generated, ignored) | Submission frontend plus unchanged shared application under `core/` | Product at `/`, professor demo at `/demo/`; generated by `node scripts/build-frontend.mjs` |
| [`dist/`](dist/) | Archived benchmark frontend and shared application/engine source | `index.html`, `app.mjs`, `engine.mjs`, `study.mjs` |
| [`simulator/`](simulator/README.md) | Policies, public adapters, model/browser runners, reports, and audits | `runner.mjs`, `policy.mjs`, `model-adapter.mjs`, `browser-runner.mjs` |
| [`simulator/v5-4/`](simulator/v5-4/) | Isolated final comparison, positive paraphrase evidence, cases, configs, and source freeze | `cli.mjs`, `policy.mjs`, `evidence.mjs`, `validation.mjs` |
| [`configs/`](configs/README.md) | Generic and historical benchmark configurations | Config catalog |
| [`tests/`](tests/README.md) | Node tests, browser checks, independent verification/replay, and reference fixtures | `*.test.mjs`, `verify-*.py`, `replay-*.mjs` |
| [`scripts/`](scripts/) | Syntax checks and synthetic review-workspace fixtures | `check-simulator.mjs`, `generate-qa-fixtures.mjs` |
| [`docs/`](docs/README.md) | Development, benchmarks, research, workflows, and release history | Documentation index |
| [CI workflow](.github/workflows/test.yml) | Automated checks and benchmark artifact uploads | Job definitions |

Despite its name, `dist/` contains handwritten source, not disposable generated output. Its bytes are part of historical source freezes; make presentation changes in `frontend/` so those benchmarks remain reproducible. [The architecture guide](docs/development/ARCHITECTURE.md) explains each subsystem and the policy/adapter/evaluator boundaries.

For a live demonstration, search **James Webb telescope**, open **Why this result?**, and follow a real source link. Try **calender events** and review any available editable suggestion, edit it before selecting **Apply correction**, then use **Undo** to return to the original search. Suggestions depend on returned text; valid names such as Bullón should not be assumed to be misspellings. Use `/demo/` for the original **calender** example and Exact/Flexible/Assisted comparison.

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
