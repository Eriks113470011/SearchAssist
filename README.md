# SearchAssist

## Broad validation of V1.5

The new `validate:broad` command evaluates frozen V3/V4 policies on 24 fresh synthetic challenges. Separate configurations expand the controlled model and browser coverage across profiles and seeds. Read [the validation guide](docs/BROAD-VALIDATION.md) for commands, findings, artifacts and limits. Wrong selections and correct-to-wrong regressions remain visible; this milestone does not tune the policies.


A working first HCI prototype based on Erik Swanson’s project abstract and 26 survey responses. The app explores whether transparent approximate matching and recovery controls can improve directory search. No participant evaluation results are claimed.

## V1.5: reduce unnecessary skips

New runs default to volunteer policy V4. It inspects plausible candidates before giving up, derives query cues from attended titles, and uses topical prompt/title rewrites while preserving the rejection of unrelated results. A remains literal search; the earlier V2/V3 policies remain selectable.

Run `npm run investigate -- --config configs/investigation-smoke.json --output simulation-runs/recovery-comparison-001`, then open its `report.html`. The supplied comparisons now pin V3/V4 and show skip reasons as well as outcomes. See [the V1.5 recovery-policy guide](docs/RECOVERY-POLICY-v1.5.md) for full-profile/browser reruns and historical replay instructions. All results remain synthetic and uncalibrated.

## V1.4 investigation tools (historical defaults)

Run `npm run investigate -- --config configs/investigation-smoke.json --output simulation-runs/investigation-001`, then open `simulation-runs/investigation-001/report.html`. Ordinary simulation reports now link to `failure-inspector.html` and export `failures.csv`. Set `policyVersion` to `v2` or `v3` for historical replay; V1.5 runs default to `v4`.

The investigation compares legacy/revised policies, noise/typing controls and (in the browser configuration) interruption controls while retaining wrong answers, skips and modeled effort. Separate synthetic sanity cases cover absent, ambiguous and misleading results. See [the V1.4 guide](docs/INVESTIGATION-v1.4.md) for full-profile/browser commands, definitions and limitations. All behavior assumptions remain uncalibrated; these are software checks, not volunteer observations.

## Run locally

No build, package installation, API key, or database is required. Use an HTTP server because browser ES modules do not run reliably from file URLs.

```bash
cd dist
python3 -m http.server 8080
```

Open http://localhost:8080. Core functionality works without external services. An optional Google Fonts stylesheet falls back to system fonts when unavailable.

## What is included

- A responsive directory containing 48 synthetic entries across Tools, Services, Resources, Places, and Forms.
- Exact, conventional fuzzy, and SearchAssist search conditions.
- Matching for normalized literal phrases, whole words, spelling distance including adjacent transpositions, word prefixes, reordered words, and explicitly stored aliases/synonyms.
- Evidence highlights, field-specific short explanations, optional explanations on request, editable correction suggestions with undo, category/title filters, and controls for approximate results.
- Keyboard operation using Tab, Enter, Escape, slash to focus search, and arrow keys between result titles. Visible focus, underlined highlights, labelled inputs, modal dialogs, and live result announcements.
- Research and insights page with aggregate survey findings and evidence-to-design mappings.
- A guided within-subject evaluation with all six condition orders, three task-set rotations, twelve trials, saved post-block rating drafts, trial CSV, condition-summary CSV, and a restorable session JSON event log.
- Pause/resume and reload recovery that preserve the current query, suggestion undo, completed tasks, and recorded active time. Restored sessions require an explicit Resume.
- Reproducible aggregate survey-analysis script, source notes, and an evaluation protocol.
- A seeded fast participant-behavior simulator with six configurable profiles, synthetic-only reports, action traces, and auditable timing costs.
- A review ZIP bundle with aggregate reports by default, optional full workspace/individual CSVs, and a SHA-256 integrity manifest.
- A synthetic fixture generator and acceptance guide for checking the complete workflow.
- Incremental review imports that preserve earlier choices, notes, and settings, recheck duplicate codes, and support undo of the latest addition.
- A facilitator workspace with balanced participant assignments, batch session review, explicit duplicate resolution, timing exclusions, and participant-condition and inclusion-log CSV exports.
- Portable workspace JSON files that preserve the generated assignment plan, full review recordings, choices, filters, and optional per-file decision notes for another visit or device.
- Within-participant comparisons for B − A, C − A, and C − B, with matched task-type timing, participant counts, and paired participant/summary CSV exports.
- Submitted confidence, trust, and ease rating distributions and medians, matched higher/same/lower counts, and two aggregate rating CSVs.
- An offline, printable aggregate study summary with an in-workspace preview and matching HTML/JSON downloads.
- Study coverage against the generated plan, all 18 condition-order/task-rotation counts, per-recording assignment checks, and three coverage CSV reports.

## Files

| File | Purpose |
| --- | --- |
| `simulator/cli.mjs` | Local synthetic-model runner, bounded output, source/payload fingerprints |
| `simulator/policy.mjs` | Public-observation-only search decisions with no evaluator access |
| `simulator/model-adapter.mjs` | Actual engine behind an approximate guided-interface projection |
| `simulator/report.mjs` | Synthetic-only reports, CSVs and session artifacts |
| `configs/simulator-smoke.json` | One-profile 18-session / 216-task configuration |
| `configs/simulator-profiles.json` | Six-profile 108-session / 1,296-task configuration |
| `docs/SIMULATOR-v1.1.md` | Simulator commands, parameters, definitions, limits and next steps |
| `dist/index.html` | App shell and accessible controls |
| `dist/styles.css` | Responsive visual design |
| `dist/app.mjs` | Views, result rendering, recovery, and local study workflow |
| `dist/study.mjs` | Versioned session state, timing, validation, restoration, summaries, and CSV exports |
| `dist/workspace.mjs` | Assignment schedules, read-only batch validation, additions/undo, inclusion rules, and descriptive comparisons |
| `dist/workspace-view.mjs` | Facilitator workspace interface and local file controls |
| `dist/review-bundle.mjs` | Snapshot export, aggregate/full bundle modes, file manifest, and SHA-256 digests |
| `dist/zip.mjs` | Bounded standard stored ZIP entries with CRC32 and fixed safe paths |
| `dist/review-project.mjs` | Versioned workspace JSON validation, saving, and reopening |
| `dist/ratings.mjs` | Submitted ordinal rating distributions, medians, matched directions, and aggregate CSVs |
| `dist/paired.mjs` | Matched participant comparisons, timing eligibility, differences, and paired CSVs |
| `dist/study-summary.mjs` | Aggregate snapshot, explicit field allowlists, offline HTML print layout, and summary JSON |
| `dist/coverage.mjs` | Batch coverage, assignment mismatches, plan/actual counts, and coverage CSVs |
| `dist/engine.mjs` | Shared deterministic matching engine and explanations |
| `dist/data.mjs` | Synthetic directory and curated relationships |
| `tests/search.test.mjs` | Matching, conditions, evidence, filters, and study-target regression checks |
| `tests/study.test.mjs` | Timing, query recording, all 18 study assignments, restore validation, and exports |
| `tests/workspace.test.mjs` | Balanced schedules, duplicates, partial sessions, timing exclusions, and review exports |
| `tests/simulator.test.mjs` | Config, replay, answer-key boundaries, costs, synthetic separation and CLI exports |
| `tests/verify-simulation.py` | Independent verification of simulation artifacts in CI |
| `tests/review-bundle.test.mjs` | ZIP structure, privacy omissions, snapshots, backups, digests, and error paths |
| `tests/verify-bundles.py` | Independent ZIP/CRC/SHA and CSV/JSON verification of browser downloads in CI |
| `tests/review-addition.test.mjs` | Additive imports, preserved decisions, duplicate rechecks, limits, undo, and workspace round-trips |
| `tests/review-project.test.mjs` | Project round-trips, validation, recording isolation, decision notes, and limits |
| `tests/ratings.test.mjs` | Submitted versus draft ratings, ordinal distributions, matched sets, inclusion rules, and exports |
| `tests/paired.test.mjs` | Comparison signs, full-block eligibility, matched timing, equal weighting, missing data, and CSV measurements |
| `tests/study-summary.test.mjs` | Aggregate agreement, missing values, privacy omissions, settings, units, and read-only reports |
| `tests/coverage.test.mjs` | Imported versus included codes, assignment matching, balance counts, duplicates, partial sessions, and coverage exports |
| `tests/browser.mjs` | Chromium checks for study recovery, imports/downloads, workspace decisions, and mobile overflow |
| `docs/survey-summary.json` | Aggregated counts, denominators, source fingerprint, and quality notes |
| `docs/analyze_survey.py` | Workbook analysis using openpyxl; raw text is not exported |
| `docs/RESEARCH.md` | Survey findings and project-method update |
| `scripts/generate-qa-fixtures.mjs` | Creates isolated synthetic clean and edge-case session files |
| `docs/ACCEPTANCE-v1.0.md` | Expected synthetic results and manual release checks |
| `docs/EVALUATION.md` | Study protocol, measurements, and interpretation limits |

Run all automated tests with `npm test` (Node.js 22 or later). Run module syntax checks with `npm run check`. Neither command needs package installation.

For browser QA, run `npm install`, `npx playwright install chromium`, and `npm run test:browser`. Alternatively, set `SEARCHASSIST_CHROMIUM_PATH` to an installed Chrome/Chromium executable. The browser test starts its own temporary HTTP server and uses synthetic recordings. GitHub Actions prefers Chrome/Chromium already installed on the runner and falls back to installing Playwright Chromium and its operating-system dependencies when none is available. Screenshots and a printed study-summary PDF are generated under `test-results/` for internal layout review.

Reproduce survey counts with `python3 docs/analyze_survey.py /path/to/responses.xlsx docs/survey-summary.json`. This script requires `openpyxl` in your Python environment. The supplied source workbook and abstract are not included in this repository or app.

## Search definitions

**A Exact:** case-insensitive, accent-insensitive, punctuation-normalized literal phrase containment across title, category, description, and tags. This is not whole-record equality. Prefixes that happen to be literal substrings can therefore match in A.

**B Fuzzy:** the literal search plus curated alias/synonym equality, per-word prefix recovery, Damerau-style adjacent-transposition edit distance, reordered words, and partial-query matches. Short tokens are not fuzzily expanded. The same B engine and ranking power C.

**C SearchAssist:** B’s ranking plus explanations, highlighting, suggestions, and grouping. Result scores are deterministic ranking heuristics and are not shown as confidence probabilities. Partial-query results require at least half the query tokens to match; unmatched words are explicitly disclosed.

The engine is intentionally small, interpretable, and bounded. It is not a web search engine, an LLM, a semantic embedding model, or a production search backend. Stored relationships are editorial examples for the experiment; survey examples inform some choices but do not establish universal equivalence.

## Study data

The study stores data in browser `sessionStorage` after a local recording acknowledgement. Data remain in this tab across reloads, subject to browser behavior; closing the tab generally clears them. Export before leaving. A browser denying storage can prevent recovery after reload. There is no central participant database or automatic upload. Hosting infrastructure can retain ordinary request logs, but typed queries are not put in URLs or sent by app code. No analytics scripts are used.

Result CSV neutralizes leading spreadsheet formula characters. JSON preserves entered query text. Treat exports as study data and avoid personal information. Do not pool QA sessions with participant data.

Active time uses a monotonic clock and accumulates across resumptions. Manual pauses, navigation away from the task, hidden tabs, and page exits stop active timing. Reload recovery and imported JSON sessions open paused. Wall time includes interruptions and time away; it uses the device clock and can be affected by clock changes. An abrupt exit can lose active time since the last checkpoint (normally up to one second; browser scheduling can delay it). `elapsedMs` and `activeElapsedMs` both report active time; `wallElapsedMs`, `pauseCount`, `resumeCount`, and `restored` describe interruptions. Define how to review interrupted trials before collecting data.

To restore, open **Run a study**, choose a v0.2 session JSON file under 1 MB, and choose **Resume task** when ready. Invalid files are rejected before replacing the current session; replacing a valid current session requires confirmation. Export the current JSON first to keep both sessions. Unfinished ratings are also restored. v0.1 JSON uses different timing semantics and cannot be imported into v0.2; any v0.1 session already stored in the tab remains available as an original JSON download. Keep v0.1 and v0.2 timing analyses separate.

## Status

Version 1.3 adds scheduled interruptions and synthetic recovery to isolated browser execution and recorder reconciliation to the local seeded simulated-participant baseline for behavior scenarios and functional testing. The recording schema remains v0.2 with the same dataset, tasks, engine, and timing definition, so v0.2 recordings remain restorable and reviewable. The application version shown in navigation is independent of the recording-schema and workspace-project versions. See `docs/RELEASE-v1.3.md` for workflow and verification. Accessibility features require screen-reader and physical-device testing. Real participant evaluation, task-difficulty calibration, formal comprehension measures, and a validated usability instrument remain future work. `docs/EVALUATION.md` explains the design limits.

## Facilitator workspace

Open **Study workspace** to generate 1–180 numbered assignments. Every 18 consecutive assignments cover all six condition orders crossed with three task rotations once. Start numbering where the previous schedule stopped to continue its sequence. This is deterministic balancing; it is not randomization, a recruitment target, or a power calculation. Download the schedule to retain it. **Set up session** fills the normal study form and still requires the recording acknowledgement; export and clear an existing session before setting up another participant.

Review up to 60 session JSON files at once, totaling at most 10 MB and at most 1 MB per file. Use **Replace review with session JSON files** to replace the current batch, or **Add session JSON files** to extend it without losing earlier choices and notes. Invalid files are isolated with per-file messages. Only completed sessions are included by default. All files sharing a participant code (case-insensitive) are excluded until exactly one is selected. Duplicate checks always use the whole current review, including any files added later. Reloading clears the review; source files and the current study recording are untouched.

The optional timing filter excludes paused, resumed, or restored trials from timing means only; success denominators still include those trials. Choose analysis rules before collecting data. Comparisons show equally weighted participant means, with contributing participant counts per condition. When incomplete sessions are included, condition groups can contain different people; the display does not perform paired or inferential tests. Empty means stay blank in CSV.

Download the participant-condition CSV for one row per included recording and condition, and the inclusion log for every imported file and its inclusion reason. Both exports record the partial-session and interruption filters. They contain participant codes and source file names, but omit typed queries and participant observation notes. The inclusion log also includes optional reviewer decision notes. They are descriptive analysis inputs, not a central participant database; full recordings remain available in the original JSON files.

## Save and reopen a workspace

Choose **Download workspace JSON** in Study workspace to keep a generated assignment plan, imported recordings, duplicate decisions, inclusion choices, all three analysis settings, and decision notes. Generate the assignment schedule before saving edited plan fields. The unsaved-changes message tracks workspace edits; CSV downloads do not mark the workspace as saved. Nothing is saved automatically, and reload still clears the in-memory workspace.

On a later visit or another device, choose the saved file through **Open workspace JSON**. Validating the entire project happens before a replacement prompt or any state change. Damaged or unsupported projects leave the current workspace intact. Replacing an existing review or unsaved plan requires confirmation. Individual session JSON belongs in **Review session exports**, while workspace JSON belongs in **Open workspace JSON**. Neither opening nor reviewing projects resumes or replaces the active study recording.

Workspace JSON uses `searchassist-review-project`, project version 2, and a 12 MB file limit. Version 2 preserves the paired-timing setting. v0.4's version-1 workspace files still open, with successful-only paired timing enabled by default; subsequent saves use version 2. Older v0.4 apps cannot open version-2 projects, so keep original version-1 files when needed. Its embedded recordings must pass the same v0.2 checks and 60-file / 10 MB aggregate / 1 MB-per-recording limits as the review. Duplicate groups and comparison results are recomputed. Invalid source files retain only their name, error, choice, and decision note; their original invalid contents are not stored.

**Workspace JSON contains the full validated recordings, including typed queries and participant observations.** Keep it with the original study data and do not commit it to the repository. The CSV reports remain reduced outputs; the inclusion log carries your decision notes. Notes are limited to 1,000 characters per review file. Opening a workspace restores those notes and decisions, including unresolved duplicate conflicts, without silently resolving them.

## Within-participant comparisons

The workspace now shows B − A (Fuzzy minus Exact), C − A (SearchAssist minus Exact), and C − B (SearchAssist minus Fuzzy). Each pair uses the same participants on both sides and requires all four trials in both condition blocks. A completed block does not require a submitted block rating because paired reports compare task success and timing only. Incomplete sessions remain opt-in; when included, different pairs may have different eligible participants.

Success difference is comparison success proportion minus reference success proportion, in percentage points. For example, 3/4 in B versus 2/4 in A is +25 percentage points for B − A. The summary averages participant differences equally. Success uses all four trials in each block, including wrong choices and skips, regardless of timing filters.

Paired timing matches spelling, alias, partial, and reordered task types within the participant. **Require correct selections in both conditions** is enabled by default; unchecking it includes wrong choices and skips in timing. When interruption exclusion is enabled, an interruption on either side removes that task type from both sides. Each participant's eligible type differences are averaged, then participant means are averaged with equal weight. No eligible types means a missing timing value, not zero. Counts of timing participants and matched type pairs are shown. Successful-only results describe jointly successful types; type coverage can differ between participants and comparisons. Matching type does not validate equal task difficulty.

A negative active-time difference means less active time in the comparison condition. These are descriptive comparisons, without p-values, confidence intervals, or causal claims. Choose analysis rules before collection. The original condition table remains available and can use different participant or timing subsets from the paired table.

**Paired participant CSV** includes one row per selected session and comparison, including ineligible pairs with missing values and an explanation. It records block counts, success differences, matched type coverage, timing means/differences, excluded types, and all applicable filters. **Paired summary CSV** contains three aggregate comparison rows with participant counts and means. Both omit queries and participant/reviewer notes. Computed negative numbers remain numeric in CSV; spreadsheet formula protection still applies to user-supplied strings.

## Study coverage and assignment checks

**Study coverage** compares the generated or restored assignment plan with this imported batch. Generate the schedule after editing its fields. The summary distinguishes planned codes with a valid imported recording, planned codes not imported, and planned codes without an included recording. A recording can be imported yet excluded by your choices, duplicate-resolution rules, or incomplete-session setting. Code matching is case-insensitive and otherwise exact: `p001` matches `P001`, while `P1` does not.

Expand **Planned participant progress** for one row per assignment. It shows imported-file counts, included progress, and whether the included recording's order and task rotation match the plan. **Recording assignment checks** covers every imported file, including excluded copies, and flags invalid recordings, codes outside the current plan, and order/rotation differences. Invalid JSON has no trusted participant code; the app does not infer one from its file name.

**Condition order and task rotation counts** always lists all 18 combinations. Planned counts come from the generated schedule. Included and included-complete counts use each selected recording's actual order/rotation, including unplanned codes and mismatches. Included-matching-plan counts require a planned code with both settings matching. Each included participant code contributes once after duplicate resolution. These are counts for the current batch, not a recruitment target or a test of statistical balance.

Checks are descriptive and never change inclusion, overwrite recorded assignments, or affect timing/success calculations. Review a mismatch against the study log and change inclusion manually if appropriate. “Not imported” does not mean that a person did not participate: a recording may simply be outside the current batch. A plan may contain up to 180 assignments while the review remains limited to 60 files at a time.

Download **Coverage CSV** for every planned code, **Balance CSV** for all 18 combinations, and **Assignment checks CSV** for every imported file. They record `coverage-v1`, the plan prefix/start/count, and the incomplete-session setting alongside the counts, inclusion flags, or assignment checks. Numeric rotation indices use 0–2; readable task-cycle labels are included. They omit queries, participant observations, and reviewer notes. Source file names and participant codes are retained where relevant.

Coverage is recomputed from existing workspace data rather than stored as a trusted summary. Workspace project version 2 is unchanged; version-1 and version-2 projects still open, and reopening restores the plan and review decisions used to reconstruct coverage. No additional participant data are uploaded or persisted.


## Printable study summary

After importing a review batch, choose **Preview study summary**, **Download summary HTML**, or **Download summary JSON**. Generate the assignment schedule first if you edited its fields. The report includes the generated plan's aggregate coverage, imported/included/excluded counts, all three analysis settings, condition results, paired differences with denominators, submitted rating distributions and matched directions, all 18 order/rotation cells, and interpretation limits. Reports can be created even when all imported recordings are invalid or excluded; unavailable results remain explicitly missing.

The HTML is self-contained, has no scripts or external assets, and works offline. Open the downloaded file in a browser and use **Print** to print or save as PDF. The print stylesheet uses US Letter with separate pages for context/coverage, outcomes, balance, and post-block ratings. The sandboxed preview is for reading; use the downloaded HTML for printing. Browser print settings can change pagination.

HTML and JSON share a single timestamped snapshot until you change the workspace. Changes to the plan, imported batch, inclusion decisions, notes, or filters discard the preview and cached snapshot. Closing a preview preserves the current snapshot. Creating or downloading reports does not change recordings, inclusion choices, workspace contents, or unsaved status.

The JSON uses `searchassist-study-summary`, summary version 2, application version 1.3, and explicit units: success proportions (0–1), success differences in percentage points, active times/differences in milliseconds, and ordinal rating responses from 1 to 7. HTML converts time to seconds and success to percentages. Both use the existing calculations without adding significance tests, confidence intervals, or winner labels. A missing result is `null` in JSON and “Not available” in HTML; a genuine zero remains zero.

These aggregate reports omit participant codes, source file names, plan prefixes, recorded queries, participant observations, reviewer notes, and individual result rows. Small-group counts can still identify people in context; this is not a guarantee of anonymity. Keep the workspace, original recordings, inclusion log, and detailed CSVs for the underlying audit. Summary JSON is an output report, not a restorable workspace file. The recording schema stays 0.2 / 2 and workspace project version stays 2 (versions 1 and 2 remain readable).


## Post-block ratings

The workspace summarizes the three separate seven-point questions already collected after each condition block. Confidence ranges from **Not at all confident** to **Very confident**; trust from **Not at all** to **Very much**; ease from **Very difficult** to **Very easy**. These are custom ordinal questions, not a validated usability scale. They are not combined into a score.

The distribution table has one row per condition and question (nine rows). It reports submitted and missing counts, the median, and counts for every response from 1 to 7. Missing means an included recording has no submitted rating for that condition; unfinished drafts never count. The median is null/blank when no responses exist. With an even number, it averages the two middle responses and can fall between two scale points. No means, imputation, or interval-scale assumptions are added.

The matched table has nine rows for the three condition comparisons and questions. It requires both submitted ratings from the same included participant, counts matched and unpaired participants, and shows how many reported a higher, same, or lower rating in the comparison condition. Higher + same + lower equals matched. B − A compares Fuzzy with Exact; C is SearchAssist. These ordinal directions do not measure effect size or significance, identify a winner, or establish a causal effect. Condition rows and comparison pairs can contain different participants when incomplete sessions are included.

Existing inclusion choices, duplicate resolution, and incomplete-session inclusion apply. The interruption and successful-only timing settings do not affect ratings. Both rating CSVs are aggregate reports with nine rows, the rating-definition version, scale anchors, and the incomplete-session setting. They omit codes, filenames, queries, observations, and reviewer notes. They can be downloaded for an imported batch with no included recordings, showing zero counts and missing medians; an empty workspace disables their buttons.

The printable summary now has a fourth section for ratings. Summary JSON version 2 adds `ratingScale`, `ratings`, `pairedRatings`, and a rating unit; previous fields keep their meanings. Old downloaded version-1 reports remain standalone outputs. Summary files are not imported as workspaces. Recording schema 0.2 / 2 and workspace project version 2 are unchanged, and reopening existing workspaces recomputes rating results from submitted ratings.


## Add recordings to a review

Choose **Add session JSON files** to extend the current review, including an initially empty one. Existing file positions, explicit inclusion/exclusion choices, decision notes, the generated assignment plan, and analysis settings are kept. New candidates are appended, validated, and checked for repeated codes across the entire review. Invalid files are isolated as before. Adding the same export again creates another candidate; the app does not silently discard it.

A newly repeated code that was previously included by default becomes excluded until you explicitly choose one candidate. An earlier explicit selection is retained, while a new duplicate starts unselected. Earlier unresolved conflicts stay unresolved. Code matching remains case-insensitive. Check the inclusion table before reporting; additions can therefore change included counts, coverage, task comparisons, and ratings. Save the workspace to keep the combined review.

**Undo latest addition** removes only the most recent added group and its notes. Choices and notes you edited on earlier files are kept, along with the current plan and settings. Duplicate flags return to the previous group structure, so default inclusion can change again when a repeated code becomes unique. Only one addition can be undone. A later addition becomes the new undo target; undo does not walk backward through earlier additions. Undo is available only during this visit and resets when you successfully reopen, replace, or clear a review. Downloading reports or saving a workspace does not reset it. The undo history is not stored in workspace JSON.

The combined review must stay within 60 files and 10 MB. During an addition, size checks count the retained valid recording JSON plus incoming file bytes; invalid source contents from earlier imports are already discarded and are not reconstructed. Each incoming recording must still be at most 1 MB to validate. File-count, combined-size, or read failures leave the existing review and undo target intact. An oversized individual file can be isolated as invalid when the combined batch remains within its limits. Clearing, undoing, or starting a newer import cancels an older pending import's eventual state update.

Additions and undo invalidate the summary preview and mark the workspace unsaved. They never resume or replace the active study recording. The recording schema, workspace project version 2, summary version 2, and all analysis definitions are unchanged.


## Download a review bundle

Choose **Download review bundle ZIP** after importing recordings and generating any edited assignment fields. By default the archive contains nine files: manifest, instructions, offline summary HTML/JSON, and aggregate condition, paired, rating-distribution, matched-rating, and balance CSVs. Extract it before opening the HTML. Bundle CSV times use milliseconds, success proportions use 0–1, success differences use percentage points, and ratings retain their 1–7 ordinal scale. HTML uses seconds and percentages. Analysis settings and units are recorded in the manifest and summary JSON. No-data values stay null/blank.

The default bundle omits individual codes, filenames, plan prefixes, queries, observations, reviewer notes, and individual rows. It is not a restorable workspace backup. Small-group counts can still identify people in context. To include a backup, explicitly check **Include the workspace backup and participant-level CSVs**. The full archive normally adds seven files under individual/, including workspace.json with complete recordings and notes. Reopen the extracted workspace JSON through the existing file control. Participant-condition and paired-participant CSVs are omitted when there are no included recordings; the manifest records those omissions. Invalid files remain in the audit and workspace without their original invalid source bytes.

Each bundle captures one read-only snapshot. HTML, JSON, CSVs, and the optional workspace share its UTC date. SHA-256 digests and UTF-8 byte sizes cover every payload; manifest.json excludes itself. Digests detect changes and do not prove authenticity. ZIP files are **not encrypted**. Keep full-data archives with study data. ZIP entries are stored without compression, use standard CRC32 checks, and are limited to 32 MB. No new runtime package installation is needed. Hashing requires HTTPS or localhost; errors leave individual downloads available. If workspace inputs change during preparation, the pending download is discarded so you can retry against current data.

Bundle downloads preserve review decisions, notes, undo, and the unsaved indicator. Download workspace JSON separately to clear that indicator. Bundle format version is 1; recording, workspace, and summary schemas are unchanged.

## Check version 1.0 locally

Run `npm run fixtures:qa` to generate 18 clean synthetic sessions and three edge cases in `qa-fixtures/`. They are ignored by git and labelled QA-only. The generator refuses to overwrite existing files. Follow `docs/ACCEPTANCE-v1.0.md` for exact expected values, the correct plan prefix, duplicate/partial/invalid checks, bundle verification, workspace restoration, and print/device checks. Keep QA records separate from participant data. All automated tests can pass without establishing participant effectiveness, task calibration, or accessibility conformance.

## Simulated participants (V1.1 fast baseline)

The first implementation of [the design](docs/SIMULATOR-DESIGN-v1.1.md) is available locally:

```bash
npm run simulate -- --config configs/simulator-smoke.json --output simulation-runs/smoke-001
npm run simulate -- --config configs/simulator-profiles.json --output simulation-runs/profiles-001
```

The first command runs 18 simulated sessions / 216 tasks; the second runs six profiles across every order/rotation combination for 108 sessions / 1,296 tasks. No installation, API key, model download or network is needed beyond Node.js 22+. Outputs go to a new ignored simulation-runs directory and are never overwritten. Open report.html inside the output directory; inspect per-session traces, operator ledgers, CSVs and the source/payload SHA-256 manifest.

**All results are SIMULATED / UNCALIBRATED.** Policies receive attended public text, not hidden target IDs or engine scores. Their evidence and timing parameters are explicit hypotheses. Success follows actual chosen results; human confidence/trust/ease ratings and observed browser times are unavailable. Generated simulation formats cannot be imported as ordinary participant recordings. Keep them separate from human study data.

[The implementation guide](docs/SIMULATOR-v1.1.md) documents configuration, seeds, six profiles, modeled costs, sensitivity runs, bounds and verification. This is the fast model milestone. The browser runner is available in V1.2; V1.3 adds scheduled interruptions and recovery. Broader fault injection and empirical calibration remain subsequent milestones. The simulator does not validate actual human effectiveness or implement a full ACT-R architecture.


## Browser participants (V1.2)

Run the seeded policies against real SearchAssist controls in an isolated local Chromium browser:

```bash
npm install
npx playwright install chromium
npm run simulate:browser -- --config configs/simulator-browser-smoke.json --output simulation-runs/browser-001
```

Open `simulation-runs/browser-001/report.html`. Add `--headed` to watch accelerated execution; use `configs/simulator-browser-demo.json` for a visible, modeled-paced single-session demo. `configs/simulator-browser-profiles.json` exercises all six profiles and all 18 assignment cells.

[The browser-runner guide](docs/BROWSER-RUNNER-v1.2.md) explains pacing, configuration, real-recording checks, synthetic storage/exports, timing, failure diagnostics and limits. Browser times measure automation. Human ratings remain unavailable. The ordinary study importer rejects synthetic recordings, and normal participant workflows retain their recording schema and rating requirements.


## Interrupted browser sessions (V1.3)

Test manual pauses, navigation, native hidden tabs, reload and tagged JSON restoration:

```bash
npm run simulate:browser -- --config configs/simulator-recovery-smoke.json --output simulation-runs/recovery-001
```

This opens Chromium and checks 3 sessions / 36 tasks / 15 interruptions. Use `configs/simulator-recovery-full.json` for all 18 assignments: 18 sessions / 216 tasks / 90 interruptions. Open the generated `report.html` and inspect `interruptions.csv` for preserved query/undo/progress state, paused active-time plateaus, advancing wall time, provenance and explicit resumption. Native hidden-tab scenarios require headed mode; Linux CI uses Xvfb.

[The V1.3 recovery guide](docs/RECOVERY-v1.3.md) documents scheduling, timing, strict synthetic restore, separate storage, native visibility and failure handling. Human study imports still reject synthetic recordings, and no human ratings are fabricated. Recovery does not calibrate the behavior model against people.

### Experimental V5 constraint policy

V5 checks public requirements and attended evidence before submitting, rejects contradictions, inspects alternatives and abstains on missing evidence. V4 remains the default; the engine and A/B/C interfaces are unchanged. See [V5 behavior, limitations and reproduction commands](docs/CONSTRAINT-POLICY-V5.md) and the [pre-implementation evaluation protocol](docs/CONSTRAINT-PROTOCOL.md).

```sh
npm run validate:constraints -- --config configs/validation-constraints.json --output simulation-runs/constraints-001
python3 tests/verify-constraints.py simulation-runs/constraints-001
```

V5.1 corrects the singular/plural audience regression identified in local PR #16 testing. Original V5 remains frozen. Use the new `*-v5-1*.json` configurations and the [V5.1 Mac testing commands](docs/CONSTRAINT-POLICY-V5-1.md) to evaluate the corrected policy. Historical sanity regressions are now visible per case and guarded in CI.


### Frozen V5.1 residual audit

Trace the remaining A skips and historical spelling/distractor failures without tuning V5.1 or changing the engine, interfaces or budgets:

```sh
npm run audit:residuals -- --config configs/residual-audit-v5-1.json --output simulation-runs/residual-v5-1-001
python3 tests/verify-residual-audit.py simulation-runs/residual-v5-1-001
```

The full audit reproduces 7,380 model baseline trials, preserves all 86 residual traces and 258 failure-conditioned diagnostic controls, and cross-checks the single A browser skip against an archived CI recording. It identifies 60 vocabulary-queue skips, six typing-slip recovery skips and 20 weak-topic first-result selections. These are diagnostics on reused synthetic fixtures, not a new policy or fresh browser evaluation. See [the findings, limitations and next-step protocol](docs/RESIDUAL-AUDIT-V5-1.md).

### V5.2 prospective recovery evaluation

V5.2 copies visible prompt terms, permits one slip-prone correction of a mistyped intended query, and checks service evidence while inspecting bounded alternatives. V5.1, the engine, A/B/C, profiles and existing budgets stay fixed. The 30 new cases were committed before implementation; development, evaluation and reused regressions have separate reports. Evaluation requires a committed candidate-source freeze. See [V5.2 instructions and limitations](docs/V5-2-RECOVERY.md) and [pre-implementation protocol](docs/V5-2-EVALUATION-PROTOCOL.md).

```sh
npm run validate:recovery -- --config configs/validation-recovery-v5-2-evaluation.json --output simulation-runs/recovery-v52-eval-001
python3 tests/verify-recovery.py simulation-runs/recovery-v52-eval-001
```

### Investigate the 32 remaining V5.2 failures

This audit leaves production V5.2 and its dependency freeze unchanged. It reproduces the original evaluation grid, then uses 96 failure-conditioned diagnostic controls to examine all 32 residuals. Controls are not a new policy benchmark or estimates of net improvements. See [findings, limitations and next evaluation requirements](docs/V5-2-RESIDUAL-AUDIT.md).

```sh
npm run audit:recovery -- --config configs/recovery-audit-v5-2.json --output simulation-runs/recovery-audit-v52-001
python3 tests/verify-recovery-audit.py simulation-runs/recovery-audit-v52-001
```
