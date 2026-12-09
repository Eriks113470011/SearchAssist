# SearchAssist usability improvements

This review uses the lecture's numbering: H5 is recognition rather than recall and H6 is error prevention. It is an implementation review and deterministic task walkthrough, not a human usability study or proof that every heuristic is fully satisfied.

## Five changes

1. **Task-focused Help (H10, H5, H7):** a header Help button opens a searchable dialog. Topics cover searching, explanations, corrections, saved results, refreshing, deletion, keyboard shortcuts, privacy, setup and search limits. Error actions open the relevant topic. Help opens without a search request.
2. **Keep results available (H1, H3, H9):** typing, changing a filter, loading, cancellation and failed refreshes retain the last completed results. A visible notice distinguishes an edited query from the displayed query. Restore displayed search restores its query and filter without a request. The timestamp stays attached to the actual displayed results.
3. **Undo individual deletion (H3, H6):** a visible deletion message offers Undo for five minutes. The server retains a bounded set of deleted snapshots temporarily in memory, identified by opaque single-use tokens. Clear all still asks for confirmation, is permanent, and invalidates Undo. Stopping the server also removes Undo. Restoring never overwrites a newer saved version of the same query/filter. There are no client-supplied snapshot imports.
4. **Plain, consistent labels (H2, H4, H8):** result explanations consistently use “Why this result?” and “result description.” Limitations remain visible: the checks do not verify full pages or guarantee relevance. User-facing cache messages avoid API terminology.
5. **Contextual recovery (H9, H3):** connection/provider/time-out errors offer explicit Try again and Open saved searches actions; setup/quota errors offer relevant Help without encouraging repeated failing requests. No-results pages with a time filter offer Search any time. Retries use the failed query/filter and refresh choice; they never run automatically.

The search engine, frozen behavior policies, A/B/C research interface, configurations and historical benchmarks are unchanged.

## Task acceptance checks

| Task | Expected behavior |
| --- | --- |
| Open Help, filter “corrections,” then press Escape | Relevant instructions appear, focus returns to Help, no live search is requested |
| Search, edit the query and change its time filter | Old results remain, the notice names the displayed search, no live request is sent |
| Restore displayed search | Query and filter return to their displayed values without another request |
| Refresh while the provider fails | Previous results and date remain visible with an error and recovery actions |
| Select Try again | One explicit request repeats the failed operation; success replaces old results |
| Delete and Undo | Row disappears, visible Undo restores it without a provider request |
| Refresh a deleted query before Undo | Undo keeps the newer saved snapshot |
| Clear all after deleting a row | All rows and pending Undo actions are removed |
| Hit a quota or setup error | Relevant Help and saved searches are available; no automatic retry occurs |
| Get no results under Past week, then select Search any time | The same query is submitted with Any time; saved results are used when available |
| Use 320, 390, 768 and 1440 pixel widths | Results and Help remain readable without horizontal overflow |

## Checks

- `npm test`: database persistence, cache, token lifetime/single use/conflicts, endpoint boundaries and historical software checks.
- `node tests/heuristics-browser.mjs`: deterministic tasks above through a real browser, loopback HTTP server and labelled provider fixtures.
- Existing frontend and provider browser suites remain regression checks.

No paid API requests or new human observations are used for these checks. Human task success and satisfaction cannot be inferred from a passing software check.

## Navigation and accessibility polish

Completed saved searches create browser navigation entries containing only row IDs. Back/Forward and reload read SQLite through the history endpoint; they do not call the live provider. Missing/deleted rows show a recovery message. Unsaved responses do not create restorable navigation entries. Match-reason preferences are stored as an allowlisted value in localStorage, with a graceful fallback when storage is blocked. The introductory header becomes compact while results are displayed.

`node tests/navigation-browser.mjs` checks navigation, deleted entries, reload, preference persistence, keyboard entry/skip links, focus return and containment, progress/live status semantics, reduced-motion behavior and 200% CSS enlargement. A reduced desktop viewport also checks reflow associated with browser zoom. This is not an exhaustive WCAG or assistive-technology audit.
