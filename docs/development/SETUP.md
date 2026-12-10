# Setup and troubleshooting

Run commands from the repository root unless noted otherwise.

## Requirements

| Activity | Requirements |
| --- | --- |
| Local web product | Node.js 22.13+, SearchApi key, and an internet connection |
| Archived benchmark frontend | Modern browser and an HTTP static server; Python 3 is sufficient |
| Node tests, syntax checks, model benchmarks | Node.js 22+ |
| Artifact verification | Python 3; benchmark verifiers use the standard library |
| Browser tests/benchmarks | Node.js 22+, pinned Playwright package, Chrome/Chromium |
| Survey aggregates | Python 3, `openpyxl`, and the separately retained workbook |

## Run the local web product

```sh
cp local/env.example .env.local
# Set SEARCHAPI_API_KEY privately in .env.local
node scripts/start-local.mjs
```

The live product needs no Chromium or npm dependency installation. Open http://127.0.0.1:8080 for public web search, or http://127.0.0.1:8080/demo/ for the research interface. Keep the terminal running. A SearchApi key is required for live results; the research demo and saved snapshots work without one. Open http://127.0.0.1:8080/research/ for demo and benchmark links. See [live search details](LOCAL-WEB-SEARCH.md).

The start command builds `build/` and runs a loopback Node server. Static hosting and Python's static HTTP server cannot execute the live search endpoint. For archived benchmark UI only, use `python3 -m http.server 8081 --directory dist`.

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
