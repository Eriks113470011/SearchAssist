# Local public-web search

The product uses a local Node server and the existing Playwright dependency to read DuckDuckGo's HTML search pages in Chromium. No paid API or account is required. An internet connection and compatible Chromium are required. This is a local prototype; public search engines can block automation or change their HTML.

## Start

```sh
npm install --no-package-lock --ignore-scripts
npx playwright install chromium
node scripts/start-local.mjs
```

Skip the Chromium install if the version matching the pinned Playwright package is already installed. The start command rebuilds the frontend. Open http://127.0.0.1:8080 for the search-only product. The professor demo is at http://127.0.0.1:8080/demo/ and retains the controlled dataset, A/B/C comparison, and study workspace. Keep the terminal running and use Ctrl+C to close the server/browser.

Optional environment variables:

| Variable | Purpose |
| --- | --- |
| `SEARCHASSIST_CHROMIUM_PATH` | Absolute executable path for another installed Chromium/Chrome; compatibility with Playwright is not guaranteed |
| `SEARCHASSIST_HEADLESS=0` | Show the separate browser window used by the application |
| `PORT` | Local port, default 8080 |

The server binds only to 127.0.0.1. Do not expose it to a network as a production service. The current static Site hosting cannot launch local Chromium and is not updated by this milestone.

## Search and recovery

1. Enter a query and optionally choose a time filter, then select Search. Typing does not send requests.
2. The local adapter opens one DuckDuckGo search page in a fresh browser context. It reads organic titles, links, and snippets, removes ads and duplicate/unsafe links, and closes the context.
3. SearchAssist keeps provider order and annotates visible text using the existing engine. Results without a lexical match remain visible. This engine is not a general semantic relevance model.
4. Existing bounded constraint and V5.4 positive-paraphrase helpers expose snippet evidence and uncertainty. They do not independently read source pages or establish that a service is actually available. No simulated operator costs, human ratings, or policy success rates are attached to live searches.
5. When available, a correction comes from an engine suggestion or the existing bounded spelling evidence in the first result. Applying a correction performs a new search; Undo restores and searches the prior query. Search-engine interpretations may differ from the user's text and are shown when reported by the page.
6. Select Inspect match to read the explanation, or follow the source URL. More results can be opened directly on DuckDuckGo.

One search runs at a time, with a minimum interval between requests. Editing/clearing a query cancels its UI request and closes the active search context when available. Requests time out. The app does not persist search history, raw provider HTML, browser cookies, or personal browser profiles. Queries are sent to DuckDuckGo; provider/site privacy policies still apply.

## Failures are explicit

Verification pages, HTTP 403 access refusals, and HTTP 429 rate limits have separate error codes and messages. A bare 403 is not labelled as confirmed bot detection. All three stop the automated attempt. The app does not solve CAPTCHAs, rotate identities/proxies, patch browser fingerprints, or retry around a denial. Open DuckDuckGo directly for a normal manual search if needed. A page with neither recognizable results nor an explicit no-results marker is reported as an unsupported layout, never as a successful empty search.

If Chromium cannot start, confirm `npm install` and `npx playwright install chromium` completed in this repository, or check `SEARCHASSIST_CHROMIUM_PATH`. A static-server error means the app was served without `node scripts/start-local.mjs`. Browser HTML extraction is inherently less stable than a provider API; no promise is made that every query/network will work.

## Verify

```sh
node --test tests/local-search.test.mjs
node tests/local-search-browser.mjs
node scripts/smoke-live-search.mjs "James Webb telescope"
```

The first two commands use fake adapters or labelled provider HTML fixtures to verify input limits, URL handling, result normalization, bounded evidence, HTTP origin/file boundaries, cleanup, real Chromium parsing, UI correction/Undo, failure distinctions, and responsive layouts. They do not measure live-web retrieval quality. CI runs these deterministic checks without querying a public search engine.

The smoke command makes one real search and prints its outcome and source links. A failure exits nonzero with a specific code (`browser_unavailable`, `verification_required`, `access_denied`, `rate_limited`, `layout_changed`, `timeout`, etc.). Do not substitute fixture results for a failed live attempt. Network/browser failures and synthetic benchmark outcomes must remain separate in the project report.

All archived `dist/`, `simulator/`, configuration, package, and source-freeze bytes remain unchanged. The new local integration is not a new frozen behavior-policy version and does not extend the historical evaluation to the public web.
