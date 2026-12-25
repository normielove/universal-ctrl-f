# Development notes

## Phase 1 · v0.1.0

The local Manifest V3 build supports toolbar and shortcut activation, optional cross-tab access, main-frame text extraction, literal search, highlights, and tab switching. All packages in `package.json` are development dependencies. There is no runtime framework or external search library.

## Design decisions

### Browser boundary

The popup coordinates the work. The manifest binds `_execute_action` to the default popup, so opening it requires no service worker. Only `src/browser/` references the Chrome API. The [Tabs API](https://developer.chrome.com/docs/extensions/reference/api/tabs) exposes title and URL metadata for permitted hosts, which lets this version omit the blanket `tabs` permission. The browser module passes only the tab ID, title and hostname into the search pipeline.

The [optional host permission request](https://developer.chrome.com/docs/extensions/reference/api/permissions) runs directly inside the enable button's click handler. Until both HTTP and HTTPS patterns are granted, searches stay scoped to the current tab. The manifest sets [incognito access](https://developer.chrome.com/docs/extensions/reference/manifest/incognito) to `not_allowed`, and the tab adapter filters private tabs before dispatching reads.

### Page reads and lifetime

1. Opening the popup lists eligible tabs. A nonblank input starts a read after a 100 ms delay.
2. The tab adapter requests up to four reads at once. The injected function is self-contained because Chrome serializes it into an isolated execution environment. An iterative traversal skips editable subtrees and hidden content and separates block boundaries.
3. The adapter stops waiting after 3.5 seconds per tab. A late injection may still finish in the browser. Its response is ignored. Missing permission, closed tabs, and individual failures leave other results available.
4. Refining a query runs against the current snapshot. Clearing the input or changing access cancels queued work and drops the snapshot. Closing the popup releases the popup's state. Changes to page content or tab membership can make a snapshot stale.
5. The view uses text nodes and `mark` elements for untrusted content. It exposes a combobox and listbox, keeps focus in the input during keyboard navigation and announces result counts. A failed switch refreshes the tab list.

### Search baseline

`searchPages(pages, query)` accepts plain objects. It normalizes whitespace and performs a linear scan in input order. A Unicode-aware, case-insensitive regular expression treats the escaped query as literal text. Original offsets remain valid for highlighting even when Unicode lowercasing would change the string length.

Each matching page contributes one excerpt around its first occurrence. The excerpt allows 52 UTF-16 code units before the match and 100 after it, trimming context to nearby word boundaries when possible. All non-overlapping occurrences in the excerpt are marked. The search function has no DOM, browser, storage or UI dependency.

For a fixed query, work grows with the total text scanned. The popup holds the text of all readable pages in memory while searching. Large pages and many tabs can increase latency and memory use. For future benchmarks, measure extraction separately from `searchPages` and rendering, use a fixed synthetic corpus and record query length, document count and total text size.

## Verification

Run `npm ci`, `npm run format:check`, `npm run lint`, `npm test` and `npm run build`. The build includes `tsc --noEmit`. Vitest runs search and browser-adapter tests in Node. Extraction and popup tests use jsdom with simulated browser APIs.

The macOS browser checks used disposable profiles, two local HTTP pages and a [DevTools extension action](https://chromedevtools.github.io/devtools-protocol/tot/Extensions/). Headless Chrome and Brave opened the production popup and matched current-page text while excluding test secrets. A temporary copy with pre-granted host access passed two-tab search, keyboard switching, and a mouse click that focused the destination page in another window. The screenshot in the README uses local test pages. The shipped manifest retains optional host access.

### Manual browser checks

- Load `dist/` in each browser using the [README](README.md). Open two ordinary pages with a phrase in common, preferably in separate windows.
- Try the assigned keyboard shortcut and the toolbar icon. Verify that the search field receives focus.
- Decline **Enable all tabs**. Confirm that current-page search remains usable. Then approve access and check that the phrase produces both titles, domains and highlighted excerpts.
- Move between rows with the arrow keys, press Enter and verify window focus. Repeat with a mouse click.
- Try an empty query and a missing phrase. Keep a settings tab open to check the unavailable count. Close a matching tab during a scan and verify that other matches survive.
- Select **Use current tab only** and check browser site permissions. Verify that the broad grant is gone. Check that private windows are excluded.

The native approval dialog and physical shortcut keys remain manual checks. The automated suite exercises permission changes and window focus through mocked APIs.

## Proposed future phases

These items are outside the Phase 1 build. The order can change after measuring the baseline.

| Phase | Goal                                                                                                       |
| ----- | ---------------------------------------------------------------------------------------------------------- |
| 2     | Navigate to a passage within the page and benchmark the linear baseline on repeatable fixtures.            |
| 3     | Compare an inverted index and BM25 ranking with the baseline. Evaluate fuzzy matching separately.          |
| 4     | Evaluate incremental updates, an LRU cache and Web Workers against latency and memory targets.             |
| 5     | Assess opt-in IndexedDB persistence with deletion controls, then add and test additional browser adapters. |
