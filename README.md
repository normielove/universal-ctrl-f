# Universal Ctrl+F

Search the readable text of open webpages and jump to a matching passage. Phase 1.5 adds a floating find bar, in-page highlights and circular navigation to the local, case-insensitive linear search.

![Universal Ctrl+F showing two matches for “search” on local sample pages](docs/popup.png)

## Build and load

Use npm and a Node.js version supported by the development tools. Node 22.22.2+ on the 22.x line, 24.15+ on the 24.x line, or 26+ works with the declared engine range. This project was tested with Node 26.5.0 and npm 11.17.0.

```sh
npm ci
npm run build
```

1. Open `chrome://extensions` in Chrome or `brave://extensions` in Brave.
2. Turn on **Developer mode**, choose **Load unpacked**, and select the project's **dist** directory.
3. Pin **Universal Ctrl+F** from the browser's extensions menu.
4. Visit a regular HTTP or HTTPS webpage and click the toolbar icon or use the shortcut.

Already using Phase 1? Rebuild and click **Reload** on the existing extension card. Keep the same unpacked directory so the browser can retain your shortcut and site access choices.

## Search

Type a word or phrase to search the current page. Choose **Enable all tabs** and approve the browser prompt to include eligible tabs in other windows. The browser remembers that permission. Choose **Use current tab only** to remove the extension's broad website access.

With all tabs enabled, an empty search shows a list of eligible tabs. Entering text shows one excerpt per matching tab, in browser order. The input accepts up to 256 characters. Spaces and line breaks are normalized, punctuation is literal, and partial words match. For example, `data base` matches those words across a line break, while `data` also matches `database`.

Open a matching row to center its first hit, or click a specific highlighted word in the excerpt to jump to that occurrence. The selected passage is violet and the other hits are yellow. A compact toolbar shows the query and position. Click its text to return keyboard focus to the toolbar. A tab selected from an empty search opens normally.

![The second of three matches, spanning two inline elements](docs/navigation.png)

[View the same page in dark mode](docs/navigation-dark.png)

| Action                                                | Shortcut                |
| ----------------------------------------------------- | ----------------------- |
| Open the popup on macOS                               | Control + Shift + F     |
| Open the popup on Windows or Linux                    | Alt + Shift + F         |
| Move through the results                              | ↑ or ↓                  |
| Open the selected passage                             | Enter or click a result |
| Next or previous occurrence with the find bar focused | Enter or Shift + Enter  |
| Move between the on-page controls                     | Tab or Shift + Tab      |
| Close the popup or dismiss the find bar               | Esc                     |

To resolve a blank or conflicting shortcut, open `chrome://extensions/shortcuts` or `brave://extensions/shortcuts`. Find **Universal Ctrl+F**, edit **Activate the extension**, and press an available combination. On macOS the suggested key uses physical Control (⌃). The extension never resets a user assignment. The browser's built-in Find shortcut stays available.

## Privacy and coverage

- Opening the popup lists tab metadata. Page text is read after a nonblank query. Refining the query reuses the same in-memory snapshot. Clear the input to discard the snapshot or reopen the popup to refresh the tab list.
- An event-driven extension service worker coordinates the switch when you select a result. The destination keeps its own text snapshot, query and ranges in memory while the find bar is open. Dismiss it with **×** or Escape. There are no external requests, analytics or persistent records of queries or page content.
- The extension uses `activeTab` and `scripting` for user-initiated reads. Optional host access covers HTTP and HTTPS. The manifest disallows private browsing. The tab filter also excludes incognito tabs.
- The reader skips form controls, editable regions, common hidden elements, and embedded frames. Ordinary visible page text may still include personal information.
- Browser settings, the Chrome Web Store, local files, frozen or discarded tabs, and sites that deny injection may be unavailable. Text in images, canvas, shadow roots, embedded viewers, or unloaded areas of a page may be missing.
- The reader has no character cutoff. A tab that takes more than 3.5 seconds to answer the popup can be skipped. Very large or rapidly changing documents can still be expensive.
- When content moves, the reader compares text around the hit. Identical passages can be ambiguous. If the phrase disappears, the toolbar reports **No matches**. Exact centering is limited by scroll boundaries and page layout.

## Architecture

The [manifest](public/manifest.json) opens [index.html](index.html) from the toolbar or [action shortcut](https://developer.chrome.com/docs/extensions/reference/api/commands). Vite bundles the popup and copies the manifest and icons from `public/` to `dist/`.

| Path           | Responsibility                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/browser/` | Manage site access, list eligible tabs, inject the reader, coordinate navigation and focus windows.           |
| `src/content/` | Traverse the main document, map text to DOM ranges, paint highlights, scroll and manage the isolated toolbar. |
| `src/search/`  | Scan plain documents, produce excerpts and identify a selected passage by its offset and context.             |
| `src/popup/`   | Handle input, search state, keyboard navigation, permissions UI, rendering and styles.                        |
| `src/shared/`  | Define the data exchanged between the search, browser and popup modules.                                      |
| `src/utils/`   | Normalize whitespace and bound the wait for page reads.                                                       |
| `tests/`       | Test matching, navigation, cleanup, browser APIs and UI. Browser fixtures live under `tests/browser/`.        |

## Development

| Command                | Purpose                                                |
| ---------------------- | ------------------------------------------------------ |
| `npm run dev`          | Watch source files and rebuild the unpacked extension. |
| `npm run build`        | Check types and produce a production build in `dist/`. |
| `npm run typecheck`    | Run strict TypeScript checks without emitting files.   |
| `npm test`             | Run the Vitest suite once.                             |
| `npm run test:watch`   | Watch and rerun tests.                                 |
| `npm run lint`         | Run ESLint with type-aware rules and fail on warnings. |
| `npm run format:check` | Check formatting with Prettier.                        |
| `npm run format`       | Apply Prettier formatting.                             |

After changing files, reload the unpacked extension on the browser's extensions page and reopen the popup. Run a fresh build after changes to `public/`. The popup depends on extension APIs, so use the unpacked build for development.

Run `node tests/browser/smoke.mjs chrome` or `node tests/browser/smoke.mjs brave` after building for a local, disposable-profile smoke test. See [DEVELOPMENT.md](DEVELOPMENT.md) for the complete browser matrix, platform paths, algorithm details, measurements and limitations.
