# Universal Ctrl+F

Search the readable text of open webpages and switch to the tab containing a passage. Phase 1 provides a local, case-insensitive linear search and a baseline for future performance comparisons.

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

## Search

Type a word or phrase to search the current page. Choose **Enable all tabs** and approve the browser prompt to include eligible tabs in other windows. The browser remembers that permission. Choose **Use current tab only** to remove the extension's broad website access.

With all tabs enabled, an empty search shows a list of eligible tabs. Entering text shows one excerpt per matching tab, in browser order. The input accepts up to 256 characters. Spaces and line breaks are normalized, punctuation is literal, and partial words match. For example, `data base` matches those words across a line break, while `data` also matches `database`.

| Action                                         | Shortcut                |
| ---------------------------------------------- | ----------------------- |
| Open the popup on macOS                        | Control + Shift + F     |
| Open the popup on Windows or Linux             | Alt + Shift + F         |
| Move through the results                       | ↑ or ↓                  |
| Activate the selected tab and focus its window | Enter or click a result |
| Close the popup                                | Esc                     |

To reassign the shortcut or resolve a conflict, open `chrome://extensions/shortcuts` or `brave://extensions/shortcuts` and edit the action for **Universal Ctrl+F**. The browser's built-in Find shortcut stays available.

## Privacy and coverage

- Opening the popup lists tab metadata. Page text is read after a nonblank query. Refining the query reuses the same in-memory snapshot. Clear the input to discard the snapshot or reopen the popup to refresh the tab list.
- Search runs in the popup. There are no remote requests, analytics, background services, or persistent records of queries or page content. Site initials are rendered locally.
- The extension uses `activeTab` and `scripting` for user-initiated reads. Optional host access covers HTTP and HTTPS. The manifest disallows private browsing. The tab filter also excludes incognito tabs.
- The reader skips form controls, editable regions, common hidden elements, and embedded frames. Ordinary visible page text may still include personal information.
- Browser settings, the Chrome Web Store, local files, frozen or discarded tabs, and sites that deny injection may be unavailable. Text in images, canvas, shadow roots, embedded viewers, or unloaded areas of a page may be missing.
- Opening a result switches tabs. Jumping to the exact passage within a page is future work.

## Architecture

The [manifest](public/manifest.json) opens [index.html](index.html) from the toolbar or [action shortcut](https://developer.chrome.com/docs/extensions/reference/api/commands). Vite bundles the popup and copies the manifest and icons from `public/` to `dist/`.

| Path           | Responsibility                                                                           |
| -------------- | ---------------------------------------------------------------------------------------- |
| `src/browser/` | Manage site access, list eligible tabs, inject the reader and focus results.             |
| `src/content/` | Traverse the main document and return readable text without modifying the page.          |
| `src/search/`  | Scan plain page documents and produce excerpts split into ordinary and highlighted text. |
| `src/popup/`   | Handle input, search state, keyboard navigation, permissions UI, rendering and styles.   |
| `src/shared/`  | Define the data exchanged between the search, browser and popup modules.                 |
| `src/utils/`   | Normalize whitespace and bound the wait for page reads.                                  |
| `tests/`       | Test the search function, content filters, tab APIs and popup behavior.                  |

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

See [DEVELOPMENT.md](DEVELOPMENT.md) for engineering decisions, verification steps and planned work.
