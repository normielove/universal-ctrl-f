// Ask Vite for a self-contained classic script. It runs via scripting in the
// tab's isolated world. No Web Worker or web-accessible resource is created.
import pageUrl from '../content/page.ts?worker&url';
import { activateTab } from './tabs';
import type { NavigationRequest, Passage } from '../shared/types';

let latest = 0;
export async function navigate({ tabId, documentId, passage }: NavigationRequest) {
  const ticket = ++latest;
  const tab = await chrome.tabs.get(tabId);
  if (
    ticket !== latest ||
    tab.incognito ||
    tab.discarded ||
    tab.frozen ||
    !tab.url?.match(/^https?:\/\//)
  )
    return false;
  const target: chrome.scripting.InjectionTarget = documentId
    ? { tabId, documentIds: [documentId] }
    : { tabId };
  await chrome.scripting.executeScript({
    target,
    files: [new URL(pageUrl, import.meta.url).pathname.slice(1)],
  });
  if (ticket !== latest) return false;
  const [frame] = await chrome.scripting.executeScript({
    target,
    func: (anchor: Passage) => globalThis.__ucfOpen?.(anchor) ?? false,
    args: [passage],
  });
  if (ticket !== latest || !frame?.result) return false;
  await activateTab(tabId);
  return true;
}

// The popup can disappear on activation. The worker owns the complete switch.
chrome.runtime.onMessage.addListener((request: NavigationRequest, sender, respond) => {
  if (
    sender.url !== chrome.runtime.getURL('index.html') ||
    sender.id !== chrome.runtime.id ||
    !Number.isInteger(request?.tabId) ||
    typeof request.passage?.query !== 'string' ||
    !request.passage.query.trim() ||
    request.passage.query.length > 256
  )
    return false;
  void navigate(request).then(respond, () => respond(false));
  return true;
});
