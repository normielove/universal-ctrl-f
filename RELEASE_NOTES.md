# Universal Ctrl+F 0.1.6

This preview packages local, case-insensitive text search for Chrome and Brave. It includes the website demo and release tools in the source repository. The extension ZIP contains only the files needed to run the extension.

## What you can do

Search a word or phrase in the current page, or grant optional website access to search across tabs. Select a snippet to focus the page and center the passage. Use the floating controls to move between occurrences. Escape dismisses the find bar.

## Installation

Extract universal-ctrl-f-0.1.6.zip into a permanent folder. Enable Developer mode in your browser’s extensions manager and choose Load unpacked. Select the folder containing manifest.json. To update an existing unpacked copy, replace its production files in the same folder and click Reload.

## Permissions and limitations

The extension uses activeTab and scripting. Broad HTTP and HTTPS access is optional. Searches run on your device. Internal pages, private tabs, embedded frames, images, PDF viewers and text that has not loaded are outside the supported reader. Unresponsive tabs may be skipped after 3.5 seconds. Matching passages can move as a page changes.

## Verification

The original search and navigation were tested in Chrome and Brave on macOS. Windows and Linux keyboard assignments and the native permission dialog still need manual checks. This is a developer-mode release. No store approval is implied.
