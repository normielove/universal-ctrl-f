# Chrome Web Store submission draft

This document prepares the listing and reviewer notes for version 0.1.6. The extension has not been submitted or approved. Review all fields against the built ZIP and the current dashboard before submission.

## Listing

**Name** — Universal Ctrl+F

**Short description**

Search text across open tabs, preview matching passages and jump to the exact words. All searches run on your device.

**Detailed description**

Remember a phrase from a webpage but can't remember which tab it was in? Open Universal Ctrl+F and type the words. Search the current page or choose Enable all tabs to search accessible webpages in your other tabs and windows.

- See page titles, site names and matching text together.
- Select a result to focus its window and scroll to the passage.
- Choose a specific highlighted word in a preview to open that occurrence.
- Use the on-page arrows to move between matches. With the find bar focused, Enter moves forward and Shift + Enter moves back. Escape dismisses it.

Open the extension with Control + Shift + F on macOS or Alt + Shift + F on Windows and Linux. You can change the shortcut in the browser's extension settings.

Text matching runs locally. Website access beyond the current tab is optional. The extension does not save a search history or send webpage content to a server. It skips private tabs and editable fields. Visible page text may still contain personal information.

The reader searches eligible HTTP and HTTPS main documents. Browser settings, private windows, embedded frames, images and PDF viewers are outside its scope. A tab that is unavailable or too slow to respond may be skipped.

## Single purpose

Locate a word or phrase in readable text across user-authorized open webpages and navigate to the matching passage. Snippets, highlighting, window activation and the find bar all support that one task.

## Permission justifications

| Manifest item          | Justification                                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `activeTab`            | Provide temporary current-page access after the user invokes the extension so a single-page search works without broad site access.           |
| `scripting`            | Run the packaged reader and navigation code in the isolated world of an eligible main document to extract text, highlight matches and scroll. |
| Optional `http://*/*`  | Include open HTTP webpages from arbitrary sites after the user chooses cross-tab search. The current-tab grant cannot cover inactive tabs.    |
| Optional `https://*/*` | Include open HTTPS webpages from arbitrary sites after the same explicit choice. Users can revoke the grant.                                  |

The extension calls tab and window APIs without the blanket `tabs` permission. It has no storage, browsing history or clipboard permission. All executable extension code ships inside the ZIP. The product website and the sample demo are separate from the package.

## Data handling for reviewer assessment

- The extension handles website content, search input, titles and tab metadata locally. It inspects URLs for eligibility and displays hostnames. It does not query browser history. A webpage can contain personal or sensitive information.
- Queries trigger reads. Selecting a hit sends the query, nearby text, offset and destination identifiers through extension-local messaging. The service worker does not upload or record them.
- The popup and open page session use transient memory. Clearing the search or closing the popup drops its text snapshot. Dismissing the find bar releases the page session. Browser-managed permissions and shortcuts persist.
- No account, advertising, tracking, analytics, server transmission, sale or third-party disclosure of this content is implemented.
- Review the current dashboard definitions for website content, web history and user activity. Distinguish local processing from any collection or transmission the dashboard asks about. Review the [public policy source](../PRIVACY.md) and confirm the actual handling before making any certification.

## Capture store screenshots

1. Use the unpacked release ZIP in a clean browser profile. Use local sample pages and remove personal data, bookmarks, account details and notifications from view.
2. Use a 1280 × 800 capture area, checking the final image's pixel dimensions on high-density displays. Chrome also accepts 640 × 400. Capture between one and five images. Verify readability at the smaller size.
3. Capture the real multi-tab popup, selection of a later match, and the find bar on light and dark webpages. Keep the results and controls legible. Use PNG or JPEG exports and check the current dashboard file requirements.
4. Avoid stretching or presenting the simulated website as installed extension UI. The repository screenshots illustrate behavior and have different dimensions. Retake them at store sizes.
5. Review the 128 × 128 PNG icon. If preparing optional promotional tiles, use separate 440 × 280 and 1400 × 560 designs.

Check the current [listing guidance](https://developer.chrome.com/docs/webstore/cws-dashboard-listing) and [image requirements](https://developer.chrome.com/docs/webstore/images) before submitting assets.

## Submission checklist

- [ ] Confirm the publisher identity, support channel and any dashboard requirements with the owner.
- [ ] Check distribution rights for the name, artwork and code. Verify version and permissions against `dist/manifest.json`.
- [ ] Run `npm run verify`, `npm run package` and the extracted archive browser checks.
- [ ] Test the native permissions prompt, physical shortcuts and removal of access in a clean profile.
- [ ] Publish the website only when authorized. Verify that its `privacy.html` is publicly accessible over HTTPS, then enter the real policy URL.
- [ ] Provide actual support and homepage URLs once available. Review description, screenshots, category, language and distribution settings.
- [ ] Check the [privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) and [privacy policy requirements](https://developer.chrome.com/docs/webstore/program-policies/privacy) against this release.
- [ ] For review, explain how to open two normal webpages with a common phrase, enable all tabs, choose a result and dismiss its highlights. No sign-in is required.
- [ ] Have the publisher review all declarations and explicitly authorize submission.
