import { changeAccess, hasAllTabsAccess } from '../browser/permissions';
import { activateTab, listTabs, readPages } from '../browser/tabs';
import { searchPages } from '../search/linear';
import { locatePassage } from '../search/passage';
import { openPassage } from '../browser/open';
import type { PageDocument, TabInfo } from '../shared/types';
import * as view from './view';

let allTabs = false;
let tabs: TabInfo[] = [];
let skipped = 0;
let pages: PageDocument[] | undefined;
let scan: AbortController | undefined;
let timer: number | undefined;
let ready = false;

function cancelScan() {
  window.clearTimeout(timer);
  scan?.abort();
  scan = undefined;
  pages = undefined;
}

function tabCount(count: number) {
  return count + (count === 1 ? ' tab' : ' tabs');
}

function unavailable(count: number) {
  return count ? ' · ' + count + ' unavailable' : '';
}

function showIdle() {
  if (!allTabs) {
    view.showMessage(
      'Search across tabs',
      tabs.length
        ? 'Type to search this page, or allow website access to find text in all your open tabs.'
        : 'This page can’t be searched. Allow website access to search your other open tabs.',
      'intro',
    );
  } else if (tabs.length) {
    view.showRows(tabs, tabCount(tabs.length) + unavailable(skipped), openTab);
  } else {
    view.showMessage(
      'No searchable tabs',
      'Open a regular webpage and try again.',
      'error',
      'All tabs',
    );
  }
}

function renderMatches() {
  if (!pages) return;
  const missed = skipped + tabs.length - pages.length;
  if (!pages.length) {
    view.showMessage(
      'Couldn’t read any pages',
      'Check site access or wait for the pages to finish loading.',
      'error',
      allTabs ? 'All tabs' : 'Current tab',
    );
    return;
  }
  const rows = searchPages(pages, view.query.value);
  const scope = allTabs
    ? tabCount(pages.length) + ' searched' + unavailable(missed)
    : 'Current tab';
  if (!rows.length) {
    view.showMessage(
      'No matching text',
      'Try a shorter word or a different phrase.',
      'empty',
      scope,
    );
    return;
  }
  const summary = allTabs ? tabCount(rows.length) + ' matched' + unavailable(missed) : scope;
  view.showRows(rows, summary, openTab);
}

async function scanTabs() {
  if (!tabs.length) {
    view.showMessage(
      'No searchable tabs',
      'Open a regular webpage or check site access.',
      'error',
      allTabs ? 'All tabs' : 'Current tab',
    );
    return;
  }
  const controller = new AbortController();
  scan = controller;
  view.showMessage('Reading ' + tabCount(tabs.length) + '…', '', 'loading');
  try {
    const documents = await readPages(tabs, controller.signal);
    if (controller.signal.aborted) return;
    pages = documents;
  } catch {
    if (!controller.signal.aborted) {
      view.showMessage('Couldn’t read tabs', 'Please try again.', 'error');
    }
    return;
  } finally {
    if (scan === controller) scan = undefined;
  }
  // A user may have refined the query while the tab reads were in flight.
  renderMatches();
}

function onInput() {
  view.clear.hidden = !view.query.value;
  if (!ready) return;
  window.clearTimeout(timer);
  if (!view.query.value.trim()) {
    cancelScan();
    showIdle();
  } else if (pages) {
    renderMatches();
  } else if (!scan) {
    // Invalidate the previous selection immediately so Enter cannot open a stale match.
    view.showMessage('Searching…', '', 'loading');
    timer = window.setTimeout(() => void scanTabs(), 100);
  }
}

async function reload() {
  ready = false;
  cancelScan();
  tabs = [];
  view.showMessage('Checking tab access…', '', 'loading');
  try {
    allTabs = await hasAllTabsAccess();
    view.setScope(allTabs);
    ({ tabs, skipped } = await listTabs(allTabs));
    ready = true;
    onInput();
  } catch {
    view.showMessage('Couldn’t list tabs', 'Check extension access and try again.', 'error');
  }
}

let opening = false;
function openTab(id: number, occurrence = 0) {
  if (opening) return;
  const page = pages?.find((item) => item.id === id);
  const passage = page && locatePassage(page.text, view.query.value, occurrence);
  if (view.query.value.trim() && !passage) {
    view.showNotice('The results changed. Please choose a match again.');
    void reload();
    return;
  }
  opening = true;
  const action = page && passage ? openPassage(page, passage) : activateTab(id);
  void action
    .then(() => window.close())
    .catch(() => {
      opening = false;
      view.showNotice('That tab closed, changed or is no longer accessible. Refreshing the list.');
      void reload();
    });
}

async function toggleAccess() {
  view.access.disabled = true;
  view.showNotice('');
  try {
    const changed = await changeAccess(!allTabs);
    if (!changed) {
      view.showNotice(
        allTabs
          ? 'Access could not be removed.'
          : 'Access declined. Search is limited to this tab.',
      );
    }
  } catch {
    view.showNotice('Couldn’t change access. Check the extension’s site permissions.');
  } finally {
    await reload();
    view.access.disabled = false;
    view.query.focus();
  }
}

view.access.onclick = () => void toggleAccess();
view.retry.onclick = () => {
  view.showNotice('');
  view.query.focus();
  void reload();
};
view.clear.onclick = () => {
  view.query.value = '';
  view.query.focus();
  onInput();
};
view.query.oninput = onInput;
view.query.onkeydown = (event) => {
  if (event.isComposing) return;
  switch (event.key) {
    case 'ArrowDown':
    case 'ArrowUp':
      event.preventDefault();
      view.moveSelection(event.key === 'ArrowDown' ? 1 : -1);
      break;
    case 'Enter':
      event.preventDefault();
      view.openSelection();
      break;
    case 'Escape':
      event.preventDefault();
      window.close();
      break;
  }
};

view.query.focus();
void reload();
