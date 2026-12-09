# Local public-web search and professor setup

The search-only product uses Google organic results through SearchApi, requested by a local Node server. It no longer relies on automated DuckDuckGo browser access. The separate `/demo/` interface keeps the controlled directory and research tools for reproducible benchmarks.

## Start on your machine or the professor's machine

1. Use Node.js 22.13 or newer and download/clone this repository.
2. From the repository root, run `cp local/env.example .env.local`.
3. Open `.env.local` in a text editor and set `SEARCHAPI_API_KEY=your_actual_key`. Obtain the key from your SearchApi account. Do not paste it into chat, commit it, or put it in frontend code.
4. Run `node scripts/start-local.mjs` and open http://127.0.0.1:8080. Leave the terminal running. Ctrl+C stops the server.

The startup script loads `.env.local` from the repository root. An existing `SEARCHAPI_API_KEY` environment variable takes precedence. `PORT` optionally changes the port (default 8080). No dependency installation or Chromium installation is required for live search. A static Python server cannot call the API; use the Node start command.

For submission, provide the GitHub link and these instructions. Share the credential privately with the professor, separately from public files. Use a separate evaluation credential if your account supports one, monitor usage in the provider dashboard, and rotate/revoke the shared credential after grading. Do not send account passwords. Both machines consume the credential's account quota.

The server binds only to 127.0.0.1 and serves an allowlist of frontend assets. `.env.local` and source/configuration files are not served. The key is sent in an Authorization header to the fixed SearchApi endpoint and is never returned in API responses. Raw provider errors are not passed to the browser.

## Search behavior and limits

- One explicit Search, example, correction Apply, or Undo checks the exact query and time filter in the local history first. A cache miss makes one API search; Refresh live results always requests a new search. There are no automatic paid retries, pagination fetches, or searches while typing. One request runs at a time.
- Queries are passed unchanged with `nfpr=1` to avoid automatic spelling correction. Google may still interpret synonyms and other query features. Local correction proposals remain editable and require Apply.
- Time filters map to SearchApi's last-day/week/month/year parameters. Provider order is preserved; ads are not imported. Duplicate and unsafe links are discarded. Google redirect links may remain as Google links when not resolved by the provider; their displayed domain reflects the actual returned URL.
- Existing matching, constraint, and V5.4 paraphrase helpers annotate only the returned titles/snippets. These rules neither read the full source page nor establish real-world availability or eligibility. Results without a local lexical match remain visible.
- Successful responses are saved in `data/search-history.sqlite`, separate from frontend files and excluded from Git. Saved searches can be reopened without the API or a configured key, filtered, deleted individually, or cleared. The newest 100 matching queries are listed; filtering can find older entries. Snapshots do not expire automatically and show their original retrieval date. A failed refresh does not replace saved results. Anyone using this local app can see this machine’s history. Queries are sent to SearchApi/Google; their retention and privacy practices still apply. No enterprise zero-retention feature is assumed.
- Frozen synthetic policy benchmarks are unchanged and do not measure live-web retrieval quality.

## Test and troubleshoot

With the private key configured, this command makes **one real API search** and prints titles and source links, without printing the key:

```sh
node scripts/smoke-live-search.mjs "Pokemon"
```

Missing configuration, rejected credentials, quota/rate limits, timeouts, network failures, and malformed responses have distinct error codes. Check the provider dashboard for account/quota issues; do not repeatedly retry a failing paid request. A failed search is never replaced with synthetic results.

Deterministic checks do not use your key or consume quota:

```sh
npm install --no-package-lock --ignore-scripts
npm run check
npm test
```

For automated browser checks only, install the compatible Playwright browser with `npx playwright install chromium`. `node tests/searchapi-browser.mjs` exercises the SearchApi JSON fixture → local HTTP endpoint → frontend pipeline. `node tests/local-search-browser.mjs` retains the older DuckDuckGo HTML fixture checks for the optional adapter; it does not test today's live provider. Neither is a live retrieval-quality benchmark.

API documentation: https://www.searchapi.io/docs/google

Historical `dist/`, `simulator/`, configurations, package and source-freeze bytes remain unchanged. No new behavior-policy version is introduced by changing the live retrieval provider.

## In-app Help and recovery

The header Help button opens searchable instructions without requesting live results. Errors offer relevant recovery actions. Results and retrieval dates remain visible while editing, waiting for a new search, or after a failed refresh. Restore displayed search restores its query/filter without searching. Retry is always explicit and repeats the failed query/filter/refresh operation.

Single deletions offer Undo for five minutes while the server stays running. Deleted snapshots are temporarily held in bounded server memory with opaque single-use tokens. Undo does not overwrite a newer saved snapshot. Clear all is confirmed, permanent, and invalidates outstanding Undo actions. See [task walkthroughs](USABILITY-REVIEW.md).
