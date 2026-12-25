# Development notes

## Phase 1.6 · v0.1.6

Commit `8575470` preserves Phase 1.5. Version 0.1.6 keeps its extension search behavior and permissions. Tooling and the product website live outside the extension bundle.

- `npm run build` uses `tsconfig.extension.json` and `vite.config.ts` for `dist/`. The independent `vite.site.ts` builds the three pages under `website/` to `site-dist/` with relative assets. The website build first packages the extension, then includes the validated ZIP and its SHA-256 checksum in `site-dist/downloads/`. Only `site-dist/` is deployed. The shared logo and browser screenshots are explicit build inputs.
- The website derives normalized text and the displayed article from the same blocks in `website/samples.ts`. The ordinary `searchPages` function supplies results. The demo uses the shared literal pattern to map hits across blocks, creates text nodes and marks and scrolls just its reader. It imports no browser adapter. `SITE_REPOSITORY` provides optional GitHub links at build time.
- The site packages Inter locally from Fontsource and includes the font license. Playwright Core drives installed browsers for layout checks. The package script uses fflate to write and verify the ZIP. All three are development dependencies. No package is loaded from a CDN.
- `npm run verify` is the shared CI command. `npm run package` builds and validates the extension. See [release and Pages instructions](docs/RELEASING.md), [store preparation](docs/STORE.md), [policy](PRIVACY.md) and [changelog](CHANGELOG.md).

After a site build, run `npm run site:test` or `npm run site:test -- brave` to test the site under `/universal-ctrl-f/` with an installed browser. The test checks the demo, navigation, local assets and responsive layouts from 320 to 1440 CSS pixels. Run `npm run site:test -- screenshots` to refresh the four website captures in `docs/`. With the preview running, `npm run site:test -- local` checks the root URL on port 4173.

After packaging, `node tests/browser/smoke.mjs chrome archive screenshots` loads the extracted release and captures the current-page popup in `test-results/verified-popup.png`. It also refreshes both navigation images in `docs/`. The two-tab popup in the README comes from a separate local fixture.

The remaining sections explain how the original extension works and how the measurements were made.

## Phase 1.5 · v0.1.5

Phase 1 is preserved in commit `9b13663`. Phase 1.5 keeps the linear search and adds passage selection, scrolling, page highlights and an accessible find bar. The implementation uses TypeScript and platform APIs. All packages in `package.json` are development dependencies. No dependency or permission was added for this phase.

## From a popup result to a passage

1. The popup requests the eligible tabs, then reads main-frame text after the user types. It retains the tab ID and, when available, the browser's document ID with each snapshot.
2. The pure search function produces one excerpt per matching page. Enter or a row click selects the first occurrence. A click on the third highlighted word selects the third occurrence. This works because the excerpt always starts at or before the first hit and the popup and page use the same non-overlapping literal matcher.
3. The popup locates the chosen occurrence in its snapshot. It sends the tab ID, optional document ID, normalized query, offset and up to 48 UTF-16 code units on each side to the extension service worker. An empty-query row still performs a plain tab switch.
4. The worker checks the sender, tab and URL, then injects the packaged script and passes the passage to it in the extension's isolated world. Both injections target the original document when its ID is available. If the document was replaced, the browser can reject the request and the popup refreshes its list. This avoids applying a result to a different page at the same tab ID.
5. The destination reads its current DOM, locates the passage, installs the controls and schedules scrolling. The worker then activates the tab and focuses its current window. Closing the popup during the switch does not cancel the page's animation frame. The worker checks a monotonically increasing request number between asynchronous steps to discard superseded work.

### File responsibilities

| File                                           | Responsibility                                                                                                |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/browser/tabs.ts` and `permissions.ts`     | Limit scope to eligible tabs, manage site access, read page text and focus a selected tab.                    |
| `src/browser/open.ts`                          | Send the bounded selection request from the popup and handle a failed response.                               |
| `src/browser/background.ts`                    | Receive popup requests, validate the destination, inject the navigation script and finish activation.         |
| `src/search/linear.ts` and `passage.ts`        | Generate snippets, identify the selected occurrence and compare nearby text. Both operate on plain strings.   |
| `src/shared/types.ts` and `src/utils/text.ts`  | Define data contracts and share literal escaping and whitespace rules.                                        |
| `src/popup/main.ts`, `view.ts` and `style.css` | Manage search state, render clickable highlights as text, and guard against duplicate clicks.                 |
| `src/content/extract.ts`                       | Walk readable nodes and optionally record normalized text positions.                                          |
| `src/content/matches.ts`                       | Map ordered hits back to text-node ranges and choose the best current occurrence.                             |
| `src/content/page.ts` and `navigation.ts`      | Replace any earlier session in this document, track the selected index, refresh changed content and clean up. |
| `src/content/highlights.ts` and `scroll.ts`    | Paint ranges and center the first visible fragment through nested scroll containers.                          |
| `src/content/toolbar.ts` and `toolbar.css`     | Build the closed shadow root, controls, position announcement, keyboard handling and isolated styling.        |
| `vite.config.ts` and `public/manifest.json`    | Emit the popup and module service worker, package the injected script and register the extension action.      |

Vite's `?worker&url` bundling mode produces the standalone script URL. The browser executes the resulting classic script on the page via [chrome.scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting). This does not spawn a Web Worker. The separate Manifest V3 service worker wakes for messages and has no polling loop.

## Design decisions

### Browser boundary

The manifest binds a single [`_execute_action` command](https://developer.chrome.com/docs/extensions/reference/api/commands) to the default popup. On macOS, `MacCtrl+Shift+F` selects physical Control. The generic `Ctrl` modifier would map to Command there. Windows and Linux use `Alt+Shift+F`. The extension leaves browser-managed assignments intact. A conflict can leave the action unassigned. See the [shortcut instructions](README.md#search).

Only `src/browser/` references Chrome APIs. The [Tabs API](https://developer.chrome.com/docs/extensions/reference/api/tabs) exposes metadata for permitted hosts, so the manifest omits the blanket `tabs` permission. The adapter discards URL paths and query strings. The worker uses `runtime.onMessage`, `tabs.get`, `scripting.executeScript`, `tabs.update` and `windows.update`. The popup uses `runtime.sendMessage` for a matching result.

The [optional host permission request](https://developer.chrome.com/docs/extensions/reference/api/permissions) runs directly inside the enable button's click handler. Until both HTTP and HTTPS patterns are granted, searches stay scoped to the current tab. The manifest sets [incognito access](https://developer.chrome.com/docs/extensions/reference/manifest/incognito) to `not_allowed`, and the tab adapter filters private tabs before dispatching reads.

### Page reads and lifetime

1. Opening the popup lists eligible tabs. A nonblank input starts a read after a 100 ms delay.
2. The tab adapter requests up to four reads at once. The injected function is self-contained because Chrome serializes it into an isolated execution environment. An iterative traversal skips editable subtrees and hidden content and separates block boundaries.
3. There is no character or node cap on page extraction. The 256-unit input limit and the snippet bounds apply to the query and preview. The adapter stops waiting after 3.5 seconds per tab. A late injection may still finish in the browser. Its response is ignored. Missing permission, closed tabs, and individual failures leave other results available.
4. Refining a query runs against the current snapshot. Clearing the input or changing access cancels queued work and drops the snapshot. Closing the popup releases the popup's state. Changes to page content or tab membership can make a snapshot stale.
5. The view uses text nodes and `mark` elements for untrusted content. It exposes a combobox and listbox, keeps focus in the input during keyboard navigation and announces result counts. A failed switch refreshes the tab list.

### Search baseline

`searchPages(pages, query)` accepts plain objects. It normalizes whitespace and performs a linear scan in input order. A Unicode-aware, case-insensitive regular expression treats the escaped query as literal text. Original offsets remain valid for highlighting even when Unicode lowercasing would change the string length.

Each matching page contributes one excerpt around its first occurrence. The excerpt allows 52 UTF-16 code units before the match and 100 after it, trimming context to nearby word boundaries when possible. All non-overlapping occurrences in the excerpt are marked. The search function has no DOM, browser, storage or UI dependency.

### Normalization and offset mapping

An explicit last-in, first-out stack visits child nodes in document order. A block opening, a block closing or a line break sets a pending space. Adjacent inline text joins naturally. The reader prunes scripts, controls, editable regions, hidden subtrees, masked text, embedded content and toolbar hosts. It checks computed visibility without changing site markup.

The same reader supports two modes. A popup read returns only normalized text. On the selected page a callback also records runs of text whose original and normalized positions advance together. A run stores a text node, its raw starting offset and a half-open normalized interval `[start, end)`. Consecutive whitespace between runs contributes one space. Leading and trailing whitespace is dropped.

For example, `<b>Deep</b><br><i>  work</i>` yields `Deep work`. The second word begins at normalized offset 5 and raw offset 2 in the italic text node. Inside a run, the raw offset is `rawStart + normalizedOffset - start`. JavaScript string indices and DOM text offsets both count UTF-16 code units.

The matcher walks ordered hits and runs with a forward-only cursor. Each overlap becomes a `StaticRange` on one text node. A phrase spanning tags can produce several ranges and counts as one occurrence. Splitting prevents a range from accidentally covering an excluded control. A temporary live `Range` supplies geometry for scrolling or fallback painting.

When a page changes, the matcher scores each candidate by the matching suffix immediately before the hit and matching prefix after it. The nearest original offset breaks ties. A vanished query produces **No matches** and disabled arrows. If only the original passage vanished, another occurrence of the phrase may be selected.

### Highlighting, scrolling and session lifetime

- The [CSS Custom Highlight API](https://developer.mozilla.org/en-US/docs/Web/API/CSS_Custom_Highlight_API) paints two uniquely named sets. All hits use amber with dark text. The active hit has higher priority and white text on violet. The extension appends one constructed stylesheet and removes only its own entries and sheet.
- Without native painting, the fallback draws translucent, pointer-transparent rectangles in the toolbar's shadow tree. It recomputes visible rectangles on selection, scroll or resize, coalescing updates with `requestAnimationFrame`. It never splits page nodes, replaces `innerHTML` or changes the user's selection.
- Next and previous change an array index modulo the number of hits. A new movement replaces the pending scroll frame. The first fragment's client rectangle is measured from the innermost scroll container outward and finally against the window. The browser clamps scrolling at the document edges.
- The toolbar uses a closed shadow root, labeled buttons, a live position announcement and focus outlines. Enter and Shift+Enter move while the bar has focus. Tab reaches individual controls. Escape dismisses a session without consuming keystrokes in an editable field. The toolbar does not take focus from an active editor.
- A per-document `MutationObserver` watches content and visibility-related attributes. A 220 ms quiet period batches changes. A navigation action flushes a pending refresh. Hidden documents defer timed refreshes until visible. Refreshing alone does not move the viewport.
- Replacement, dismissal, page hide or removal of the host cancels timers and animation frames, disconnects the observer, removes event handlers, releases the session and clears its highlights. The selected page retains a text snapshot only for the open session. Different documents may have independent sessions. The extension writes no page content, queries or analytics to storage or a network service.

### Complexity

Let **V** be the visited DOM nodes, **N** the text length, **R** the number of mapped runs, **M** the hits, **F** their total range fragments and **D** the scroll ancestor depth. **K** counts fragments in the current hit. The query and context lengths are bounded. These estimates describe JavaScript work and exclude browser-dependent layout, paint, garbage collection and message transfer costs.

| Operation                                | Time                                                | Space                                                         |
| ---------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------- |
| Extract a page                           | O(V + N)                                            | O(V + N) worst case for traversal and text                    |
| Search the popup snapshots               | O(total text + number of pages) for a fixed literal | O(total text) for snapshots, plus bounded excerpts per result |
| Build or refresh a page session          | O(V + N + R + M + F)                                | O(V + N + R + M + F) peak, O(N + M + F) retained              |
| Choose the next or previous index        | O(1)                                                | O(1)                                                          |
| Update native selection and center a hit | O(previous K + current K + D)                       | O(K) for the active range set                                 |
| Redraw the fallback overlay              | O(F + client rectangles)                            | O(visible rectangles) for the overlay                         |

The trade-off is a second traversal of the selected document. It captures changes between search and click and keeps DOM references out of every other tab. While the document stays unchanged, stepping between hits avoids repeating the search.

## Verification

Run `npm ci` on a fresh checkout, then run the commands below. The extension build type-checks its own entry points. The full type check also covers tests, benchmark code and the website.

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
```

All 60 Vitest cases passed in seven suites. The original 34 cases are included. `tests/matches.test.ts` covers offsets, repeated terms, Unicode, hidden controls, dynamic edits and a hit beyond one million characters. `tests/navigation.test.ts` covers the session lifecycle, keyboard controls, native registry ownership and simulated fallback geometry. `tests/background.test.ts` checks the command manifest, document targeting, failures and racing requests. `tests/popup.test.ts` verifies the bounded message for a specific click. The Node and jsdom suites use test doubles for browser APIs.

### Reproduce the browser checks

The smoke driver uses a DevTools pipe with a fresh headless profile and serves `tests/browser/reader.html` over loopback. It uses the standard macOS application paths. Set `BROWSER_PATH` to a browser executable for other installations. Run each command separately after building.

```sh
node tests/browser/smoke.mjs chrome
node tests/browser/smoke.mjs brave
node tests/browser/smoke.mjs chrome same
node tests/browser/smoke.mjs brave same
node tests/browser/smoke.mjs chrome cross
node tests/browser/smoke.mjs brave cross
```

The default run loads the unchanged production build. The `same` and `cross` variants open a second tab in the same window or in a different window. They pre-grant HTTP and HTTPS access only in a disposable copy of the manifest. The driver deletes its temporary profile and copy when it finishes. Append `screenshots` to the Chrome command to regenerate [light](docs/navigation.png) and [dark](docs/navigation-dark.png) examples from the local fixture.

On macOS, Chrome 159.0.8154.113 and Brave with Chromium 159.0.8154.59 passed all three scenarios. Each run triggered the [toolbar action through DevTools](https://chromedevtools.github.io/devtools-protocol/tot/Extensions/) and verified that the only registered command was `_execute_action` with `⌃⇧F`. The tests selected the second of three occurrences, checked the active window and toolbar focus, examined native highlight counts, navigated a nested scroll container, wrapped in both directions, replaced the session, removed the matching content and dismissed the toolbar. A 720 px viewport placed the second hit's top at about 350 px.

### Observed performance

Three fresh production-profile runs per browser used 10,000 paragraphs and 1,070,305 UTF-16 units of body text. The query `trajectory` matched once every hundred paragraphs. All six runs reported 100 occurrences. Times below are elapsed milliseconds on this machine, rounded individually.

| Browser | Input to result samples | Median | Result selection to toolbar host samples | Median |
| ------- | ----------------------- | ------ | ---------------------------------------- | ------ |
| Chrome  | 140, 136, 162           | 140    | 38, 39, 42                               | 39     |
| Brave   | 159, 159, 143           | 159    | 39, 38, 37                               | 38     |

The first interval includes the 100 ms input delay, extraction, message transfer, search and rendering the popup state. The second starts before locating and clicking the result and ends when the automation observes the toolbar host. Both include DevTools overhead and polling at 25 ms intervals. The second interval ends before confirming visual paint or scroll completion. The test checks scrolling separately on the smaller fixture. Treat these as local smoke measurements. They do not isolate algorithm runtime or predict latency across many large tabs.

### Reproducible phase 1.6 measurements

Run `npm run benchmark` from the project root. For one browser use `npm run benchmark -- chrome` or `npm run benchmark -- brave`. Set `BROWSER_PATH` for a custom installation and select just that browser. The driver builds the extension and launches the synthetic smoke fixture three times per browser, each in a fresh profile. It verifies the body length and count before reporting medians. The script never connects to a personal profile.

After the end-to-end measurement, the harness dismisses the toolbar and runs an in-memory Vite bundle of `scripts/measure.ts` in the same local fixture. It warms up extraction and search once. Browser `performance.now()` measures another call to `extractPageText`, then a separate call to `searchPages` on the pre-extracted string. These calls exclude browser messaging, input delay and rendering. The engine produces a first-hit excerpt. Counting and highlighting all occurrences happen separately on the selected page.

Release-candidate measurements in milliseconds on the same synthetic input are shown below. Each cell lists the observed samples followed by their median in parentheses.

| Browser | Extraction              | Engine               | Input to popup      | Selection to toolbar host |
| ------- | ----------------------- | -------------------- | ------------------- | ------------------------- |
| Chrome  | 13.7, 13.0, 13.7 (13.7) | 7.6, 7.4, 7.7 (7.6)  | 164, 136, 141 (141) | 44, 38, 44 (44)           |
| Brave   | 13.3, 13.5, 13.0 (13.3) | 11.4, 7.5, 7.9 (7.9) | 142, 143, 141 (142) | 38, 38, 36 (38)           |

The original 140 ms and 159 ms medians above remain the published baseline. The independent timings are separate executions. They should not be added together or interpreted as a measured improvement between builds.

### Manual browser checks

- Load `dist/` in each browser using the [README](README.md). Open two ordinary pages with a phrase in common, preferably in separate windows.
- Try the assigned keyboard shortcut and the toolbar icon. Verify that the search field receives focus.
- Decline **Enable all tabs**. Confirm that current-page search remains usable. Then approve access and check that the phrase produces both titles, domains and highlighted excerpts.
- Move between rows with the arrow keys, press Enter and verify window focus. Repeat with a mouse click.
- Click a later marked word in a snippet. Confirm the counter selects that occurrence. Try Enter, Shift+Enter and the arrow buttons, including wraparound. Dismiss with Escape or **×** and confirm that the page's links and text selection still work.
- Test light and dark pages. Focus a text field and check that typing and Enter continue to work. Change a matching paragraph and confirm that the count updates.
- Try an empty query and a missing phrase. Keep a settings tab open to check the unavailable count. Close a matching tab during a scan and verify that other matches survive.
- Select **Use current tab only** and check browser site permissions. Verify that the broad grant is gone. Check that private windows are excluded.

The native approval dialog, physical shortcut keys and Windows/Linux configurations remain manual checks. The rectangle fallback was tested in jsdom. Both tested browsers used native highlighting.

## Known limits and privacy

Only accessible HTTP and HTTPS main documents are eligible. Internal and discarded pages, frames, shadow-root text, images, PDF viewers and unloaded virtualized content are outside the reader's coverage. CSS visibility checks are conservative and cannot detect every way a site can conceal text. Plain visible text can include personal information. The extension never sends it off-device.

Repeated, identical context can make relocation ambiguous. Highly dynamic pages can trigger additional scans, and a very common query can create many ranges. CSS scroll snapping, fixed headers, transforms and document boundaries may affect centering. On fallback browsers, viewport rectangles can be less precise inside clipped containers. The popup refreshes its snapshot on a new search rather than tracking all open pages continuously.

## Proposed future phases

These items are outside Phase 1.5 and have not been implemented.

| Phase | Goal                                                                                                       |
| ----- | ---------------------------------------------------------------------------------------------------------- |
| 2     | Benchmark the linear baseline across tab counts and document sizes using repeatable fixtures.              |
| 3     | Compare an inverted index and BM25 ranking with the baseline. Evaluate fuzzy matching separately.          |
| 4     | Evaluate incremental updates, an LRU cache and Web Workers against latency and memory targets.             |
| 5     | Assess opt-in IndexedDB persistence with deletion controls, then add and test additional browser adapters. |
