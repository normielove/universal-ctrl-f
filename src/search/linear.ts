import type { PageDocument, SearchResult, SnippetPart } from '../shared/types';
import { normalizeWhitespace } from '../utils/text';

const CONTEXT_BEFORE = 52;
const CONTEXT_AFTER = 100;

function makeSnippet(text: string, start: number, end: number, pattern: RegExp): SnippetPart[] {
  let left = Math.max(0, start - CONTEXT_BEFORE);
  let right = Math.min(text.length, end + CONTEXT_AFTER);

  // Prefer whole words. Keep bounded context even for text without spaces.
  if (left > 0) {
    const space = text.slice(left, start).indexOf(' ');
    if (space >= 0) left += space + 1;
    if (/[\uDC00-\uDFFF]/u.test(text.charAt(left))) left++;
  }
  if (right < text.length) {
    const space = text.slice(end, right + 1).lastIndexOf(' ');
    if (space > 0) right = end + space;
    if (/[\uD800-\uDBFF]/u.test(text.charAt(right - 1))) right--;
  }

  const excerpt = text.slice(left, right);
  const parts: SnippetPart[] = [];
  if (left) parts.push({ text: '…', match: false });
  let cursor = 0;
  for (const hit of excerpt.matchAll(pattern)) {
    if (hit.index > cursor) parts.push({ text: excerpt.slice(cursor, hit.index), match: false });
    parts.push({ text: hit[0], match: true });
    cursor = hit.index + hit[0].length;
  }
  if (cursor < excerpt.length) parts.push({ text: excerpt.slice(cursor), match: false });
  if (right < text.length) parts.push({ text: '…', match: false });
  return parts;
}

// The caller supplies plain page data. No tab APIs, DOM access or retained state.
export function searchPages(pages: readonly PageDocument[], query: string): SearchResult[] {
  const term = normalizeWhitespace(query);
  if (!term) return [];

  // A literal Unicode-aware pattern keeps offsets in the original string, even
  // when lowercasing a character would change its length.
  const pattern = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'giu');
  const results: SearchResult[] = [];
  for (const { id, title, domain, text } of pages) {
    const body = normalizeWhitespace(text);
    pattern.lastIndex = 0;
    const hit = pattern.exec(body);
    if (!hit) continue;

    pattern.lastIndex = 0;
    results.push({
      id,
      title,
      domain,
      snippet: makeSnippet(body, hit.index, hit.index + hit[0].length, pattern),
    });
  }
  return results;
}
