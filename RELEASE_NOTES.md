# Universal Ctrl+F 0.1.6

This preview packages local, case-insensitive text search for Chrome and Brave. It includes the website demo and release tools in the source repository. The extension ZIP contains only the files needed to run the extension.

## What you can do

Search a word or phrase in the current page, or grant optional website access to search across tabs. Select a snippet to focus the page and center the passage. Use the floating controls to move between occurrences. Escape dismisses the find bar.

## Installation

Download universal-ctrl-f-0.1.6.zip from the installation section of the website and extract it into a permanent folder. Open chrome://extensions in Chrome or brave://extensions in Brave. Enable Developer mode, choose Load unpacked and select the extracted folder containing manifest.json.

Pin Universal Ctrl+F and open it on an ordinary webpage. Choose Enable all tabs and approve optional website access to search other tabs. To revoke access, choose “Use current tab only”. For updates, replace the production files in the same folder and click Reload in the extensions manager.

## Permissions and limitations

The extension uses activeTab and scripting. Broad HTTP and HTTPS access is optional. Searches run on your device. Internal pages, private tabs, embedded frames, images, PDF viewers and text that has not loaded are outside the supported reader. Unresponsive tabs may be skipped after 3.5 seconds. Matching passages can move as a page changes.

## Verification

The original search and navigation were tested in Chrome and Brave on macOS. Windows and Linux keyboard assignments and the native permission dialog still need manual checks. This is a developer-mode release. No store approval is implied.
