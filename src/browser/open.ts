import type { NavigationRequest, PageDocument, Passage } from '../shared/types';

export async function openPassage(page: PageDocument, passage: Passage) {
  const request: NavigationRequest = {
    tabId: page.id,
    passage,
    ...(page.documentId && { documentId: page.documentId }),
  };
  const opened: unknown = await chrome.runtime.sendMessage(request);
  if (opened !== true) throw new Error('Page unavailable');
}
