import { extractPageText } from '../content/extract';
import type { PageDocument, TabInfo } from '../shared/types';
import { withTimeout } from '../utils/timeout';

function describeTab(tab: chrome.tabs.Tab): TabInfo | null {
  if (tab.id === undefined || tab.id < 0 || !tab.url || tab.discarded || tab.frozen) return null;
  if (!URL.canParse(tab.url)) return null;
  const { protocol, hostname, pathname } = new URL(tab.url);
  if (protocol !== 'https:' && protocol !== 'http:') return null;
  if (
    hostname === 'chromewebstore.google.com' ||
    (hostname === 'chrome.google.com' && pathname.startsWith('/webstore'))
  ) {
    return null;
  }
  return { id: tab.id, title: tab.title?.trim() || hostname, domain: hostname };
}

export async function listTabs(allTabs: boolean) {
  const open = await chrome.tabs.query(allTabs ? {} : { active: true, currentWindow: true });
  const regular = open.filter((tab) => !tab.incognito);
  const tabs = regular.map(describeTab).filter((tab) => tab !== null);
  return { tabs, skipped: regular.length - tabs.length };
}

async function readTab(tab: TabInfo): Promise<PageDocument | null> {
  try {
    const [frame] = await withTimeout(
      chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: extractPageText,
      }),
      3500,
    );
    if (typeof frame?.result !== 'string') return null;
    return {
      ...tab,
      text: frame.result,
      ...(frame.documentId && { documentId: frame.documentId }),
    };
  } catch {
    // Navigation, denied access and closed tabs must not lose other matches.
    return null;
  }
}

export async function readPages(
  tabs: readonly TabInfo[],
  signal: AbortSignal,
): Promise<PageDocument[]> {
  const pages: (PageDocument | null)[] = [];
  let next = 0;
  // Bound the number of simultaneous injections and preserve browser order.
  async function readNext() {
    while (!signal.aborted && next < tabs.length) {
      const index = next++;
      const tab = tabs[index];
      if (tab) pages[index] = await readTab(tab);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, tabs.length) }, readNext));
  return signal.aborted ? [] : pages.filter((page) => page !== null);
}

export async function activateTab(id: number): Promise<void> {
  const tab = await chrome.tabs.update(id, { active: true });
  if (!tab) throw new Error('Tab unavailable');
  await chrome.windows.update(tab.windowId, { focused: true });
}
