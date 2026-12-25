<img src="public/icons/128.png" alt="Universal Ctrl+F logo" width="68" />

# Universal Ctrl+F

Search the text of open browser tabs and jump directly to the matching passage. A Manifest V3 extension for Chrome and Brave, built with strict TypeScript and Vite.

[Try the five-tab demo](https://normielove.github.io/universal-ctrl-f/#demo) · [Download the extension](https://normielove.github.io/universal-ctrl-f/#install) · [Installation guide](#installation) · [Architecture](#architecture) · [Performance](#performance) · [Privacy](PRIVACY.md) · [Release notes](RELEASE_NOTES.md)

**To search your own tabs**, install the extension and choose **Enable all tabs**. The website runs the same search engine on five sample articles without accessing your browser tabs.

## Find a passage across tabs

A page title rarely contains the sentence you remember. Universal Ctrl+F searches readable page text across eligible tabs and windows. It shows an excerpt from each matching page and lets you open the exact words in context.

- Search a literal word or phrase, ignoring case and differences in whitespace.
- Start with the current page or explicitly grant access to other websites.
- Click a highlighted occurrence in a snippet to select it, including phrases split across inline elements.
- Move through all matches in the destination page with the keyboard or the floating toolbar.
- Keep text and queries on the device, with no account or persistent search history.

| Search popup                                           | Selected passage                                                                        |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| ![Popup with matches in two open tabs](docs/popup.png) | ![The second of three matches highlighted in a local test article](docs/navigation.png) |

[View the dark page screenshot](docs/navigation-dark.png)

## Interactive demo

Open the [live demo](https://normielove.github.io/universal-ctrl-f/#demo) and search for `binary search`. Select the second matching tab to jump to the passage. Use Enter and Shift+Enter to move between hits.

To run the [website](website/) locally, use Node 24.15+ on the 24.x line or Node 26.

```sh
npm ci
npm run site:dev
```

Open [the local interactive demo](http://127.0.0.1:4173/#demo).

[![Interactive demo using the local sample articles](docs/site-demo.png)](docs/site-demo.png)

## Installation

This is a manual installation for Chrome and Brave. The extension is not on the Chrome Web Store.

1. [Download the extension ZIP](https://normielove.github.io/universal-ctrl-f/#install) and extract it into a permanent directory. GitHub’s **Code → Download ZIP** contains the source code. To build from the [source repository](https://github.com/normielove/universal-ctrl-f), run `npm ci` and `npm run build`.
2. Open `chrome://extensions` or `brave://extensions`, enable **Developer mode** and choose **Load unpacked**.
3. Select `dist/` or the extracted directory containing `manifest.json`. Pin the extension and open a normal webpage.
4. Type a query to search the current page. Choose **Enable all tabs** and approve the optional website permission to search other open pages. **Use current tab only** revokes that permission.

**Try it on two real tabs.** Open [Alice’s Adventures in Wonderland](https://www.gutenberg.org/files/11/11-h/11-h.htm) and [Example Domain](https://example.com/). From Example Domain, open Universal Ctrl+F and search for `Cheshire Cat`. Select the book result to jump to the highlighted passage. Escape clears the highlights. Use the HTML book for this test because the built-in PDF viewer is outside the reader’s scope.

| Action                                        | Default shortcut      |
| --------------------------------------------- | --------------------- |
| Open on macOS                                 | Control + Shift + F   |
| Open on Windows or Linux                      | Alt + Shift + F       |
| Navigate popup results                        | ↑ / ↓                 |
| Open a result                                 | Enter                 |
| Next / previous hit with the find bar focused | Enter / Shift + Enter |
| Dismiss                                       | Escape                |

Reassign the action at `chrome://extensions/shortcuts` or `brave://extensions/shortcuts` if the browser reports a conflict. The built-in Find shortcut remains available. To update an unpacked installation, rebuild in the same directory and select **Reload**.

## Architecture

```mermaid
flowchart TD
  P[Popup] --> A[Tab and permission adapter]
  A --> E[Main-frame text extraction]
  E --> S[In-memory page snapshots]
  S --> L[Linear literal search]
  D[Demo sample articles] --> L
  L --> R[Matching excerpts]
  R -->|Extension selection| W[MV3 service worker]
  W --> N[Destination document]
  N --> M[Normalized offsets and DOM ranges]
  M --> H[Highlights, scrolling and find bar]
  R -->|Demo selection| V[Simulated tab reader]
```

The popup and demo call a browser-independent TypeScript function. The reader uses an iterative DOM walk to skip hidden and editable subtrees. A Unicode-aware escaped literal pattern preserves original offsets. An ordered scan produces one excerpt per matching page.

The chosen passage carries a text offset and bounded context. The service worker targets the original document and coordinates activation after the popup closes. On the destination page, a second walk maps normalized text back to DOM ranges. A context comparison helps relocate a passage after edits. The CSS Custom Highlight API paints the results without rewriting the page. A closed shadow root isolates the toolbar.

For a fixed query, scanning is linear in the total text length. For **V** visited nodes, **N** text units, **R** mapped runs and **F** matching fragments, building the destination ranges takes O(V + N + R + F) time and peak space. The selected index changes in O(1). Highlight updates and scrolling also depend on the active ranges and scrollable ancestors. See [development notes](DEVELOPMENT.md) for the full analysis.

## Performance

The original browser baseline used a controlled local page with 10,000 paragraphs, 1,070,305 UTF-16 units and 100 occurrences of `trajectory`. Each value is the median of three fresh-profile runs on macOS.

| Browser | Input to popup results | Selection to toolbar detection |
| ------- | ---------------------: | -----------------------------: |
| Chrome  |                 140 ms |                          39 ms |
| Brave   |                 159 ms |                          38 ms |

The input interval includes a deliberate 100 ms delay, extraction, search, popup rendering and automation overhead. The toolbar interval ends when automation detects the host. These synthetic timings vary by device, content and tab count.

Run `npm run benchmark` with both browsers installed, or `npm run benchmark -- chrome` for one. The [benchmark methodology](DEVELOPMENT.md#observed-performance) includes raw samples and separate measurements of extraction and engine execution.

## Permissions and privacy

The extension uses `activeTab` and `scripting` to search an eligible page after invocation. Cross-tab search requires optional HTTP and HTTPS site access. It excludes incognito tabs and skips form controls and common editable regions. Visible text can still contain sensitive information.

Clear the query to discard the popup's text snapshot. Close the on-page toolbar to release its session. There are no external requests from the extension, analytics or stored page records. Read the [privacy policy](PRIVACY.md).

## Development and testing

Use Node 24.15+ on the 24.x line or Node 26 with npm. Start with `npm ci`. The extension uses native DOM APIs. Vitest and jsdom cover the search, extraction, popup and navigation logic. Browser checks use installed browsers with disposable profiles.

| Command                                       | Purpose                                                  |
| --------------------------------------------- | -------------------------------------------------------- |
| `npm run dev`                                 | Rebuild the unpacked extension on source changes         |
| `npm run typecheck` · `npm run lint`          | Run strict TypeScript and type-aware ESLint checks       |
| `npm run format:check` · `npm run format`     | Check or apply Prettier formatting                       |
| `npm test` · `npm run test:watch`             | Run automated tests once or in watch mode                |
| `npm run build` · `npm run validate`          | Build the extension and validate the production files    |
| `npm run site:build` · `npm run site:preview` | Package the extension and build the site in `site-dist/` |
| `npm run site:test`                           | Test the built website under a repository subpath        |
| `npm run verify`                              | Run the complete CI checks and both builds               |
| `npm run package`                             | Create and verify `releases/universal-ctrl-f-0.1.6.zip`  |

Run `node tests/browser/smoke.mjs chrome archive` after packaging to load the extracted ZIP. Substitute `brave` to repeat the test in Brave. See the [browser test guide](DEVELOPMENT.md#reproduce-the-browser-checks) and [release guide](docs/RELEASING.md).

## Compatibility and limits

Chrome and Brave were exercised on macOS. Windows and Linux shortcuts still need physical verification. Other browsers have not been verified. The main-frame reader excludes internal pages, local files, embedded frames, shadow-root content, images and PDF viewers. A tab can be skipped after 3.5 seconds. Repeated identical context can make passage relocation ambiguous.

## Roadmap and contributions

Future work includes broader performance measurements, evaluating an inverted index and ranking, and additional browser adapters. The current release uses linear search.

For a contribution, create a focused branch, include a regression test or a reproducible example, and run `npm run verify`. Describe browser-specific behavior and privacy implications in the pull request. Keep fixtures synthetic and omit generated builds, archives, credentials and personal browsing data.

[Changelog](CHANGELOG.md) · [Engineering notes](DEVELOPMENT.md) · [Release checklist](docs/RELEASING.md)
