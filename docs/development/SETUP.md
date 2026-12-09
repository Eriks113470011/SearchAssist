# Setup and troubleshooting

Run commands from the repository root unless noted otherwise.

## Requirements

| Activity | Requirements |
| --- | --- |
| Submission frontend | Node.js 22+ to build, a modern browser, and an HTTP static server |
| Archived benchmark frontend | Modern browser and an HTTP static server; Python 3 is sufficient |
| Node tests, syntax checks, model benchmarks | Node.js 22+ |
| Artifact verification | Python 3; benchmark verifiers use the standard library |
| Browser tests/benchmarks | Node.js 22+, pinned Playwright package, Chrome/Chromium |
| Survey aggregates | Python 3, `openpyxl`, and the separately retained workbook |

## Serve the application

```sh
node scripts/build-frontend.mjs
python3 -m http.server 8080 --directory build
```

Open [http://localhost:8080](http://localhost:8080) and leave the server running. No package installation, database, API key, or inference service is needed. Rebuild after editing `frontend/`; `build/` is generated and ignored. Optional Google Fonts has system-font fallbacks.

The end-user product is at `/`. Open `/demo/` separately for the professor/research interface.

For the unchanged archived benchmark UI, serve `dist/` instead. Benchmark runners still target that interface; the product imports only its directory and engine under `build/core/`. The separate `/demo/` entry loads the archived application for research comparison and study/review tools.

## Check Node and run tests

```sh
node --version
npm run check
npm test
```

Tests/model runs need no npm installation. With nvm, activate Node 22 in the same terminal used for benchmarks:

```sh
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
nvm install 22
nvm use 22
```

Check the version again in each terminal; changing one shell does not switch another already-open shell.

## Browser automation

```sh
npm install --no-package-lock --ignore-scripts
npx playwright install chromium
npm run test:browser
```

The no-lockfile install keeps tracked package files unchanged. Alternatively, use an installed executable. Example for macOS:

```sh
export SEARCHASSIST_CHROMIUM_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
npm run test:browser
```

Use the actual executable path on your machine. Automated browser runs start a temporary HTTP server; they do not require your manual server. Native hidden-tab checks need headed mode and a display/Xvfb on Linux. See [the CI workflow](../../.github/workflows/test.yml) for operating-system dependencies and headed execution.

## Generated folders

| Folder | Contents |
| --- | --- |
| `simulation-runs/<name>/` | Reports, configs, outcomes, traces/ledgers, comparisons, and manifests; exact files vary by runner |
| `test-results/` | Browser screenshots, downloads, and printed report output |
| `qa-fixtures/` | Synthetic workspace fixtures from `npm run fixtures:qa` |
| `node_modules/` | Optional browser automation dependencies |

These are ignored. Runners accept a new direct child such as `simulation-runs/v54-development-001`; existing directories and nested output paths are refused. Keep prior runs and use a new suffix.

## Common failures

| Symptom | Check |
| --- | --- |
| Blank page/module loading errors | Serve `dist/` over HTTP rather than opening a file URL |
| Node is still version 20 | Load nvm and activate 22 in the same terminal; recheck `node --version` |
| Browser executable missing | Install Playwright Chromium or set `SEARCHASSIST_CHROMIUM_PATH` |
| Hidden-tab check fails headless | Use its headed configuration and a display/Xvfb |
| Output already exists | Choose a new run name without deleting the prior archive |
| Verifier cannot find `manifest.json` | Read the preceding runner error; a failed browser run may have only `failure.json` |
| Evaluation rejects changed sources | Use a committed, clean tracked checkout with the recorded freeze and history; do not regenerate a freeze to bypass the check |
| Old report opens after a rerun | Open the exact new `--output` directory after verification succeeds |

Chain generation and verification with `&&`. [The benchmark guide](../benchmarks/README.md) provides complete command pairs.

## Recompute the survey aggregate

With `openpyxl` installed and the raw workbook retained outside Git:

```sh
python3 docs/research/analyze_survey.py /path/to/responses.xlsx /tmp/searchassist-survey-summary.json
```

Compare with [the committed counts](../research/survey-summary.json). Only aggregates and quality notes are emitted, not respondent comments.
