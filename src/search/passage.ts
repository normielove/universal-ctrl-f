import { literalPattern, normalizeWhitespace } from '../utils/text';
import type { Passage } from '../shared/types';

const CONTEXT = 48;

export function anchorAt(text: string, query: string, offset: number): Passage {
  const end = offset + query.length;
  return {
    query,
    offset,
    before: text.slice(Math.max(0, offset - CONTEXT), offset),
    after: text.slice(end, end + CONTEXT),
  };
}

// Snippets begin at the first match. Mark n therefore identifies match n
// in the same normalized snapshot, including repeated words on the same line.
export function locatePassage(text: string, input: string, occurrence = 0): Passage | null {
  const query = normalizeWhitespace(input);
  if (!query || query.length > 256 || !Number.isSafeInteger(occurrence) || occurrence < 0)
    return null;
  const pattern = literalPattern(query);
  for (const hit of text.matchAll(pattern)) {
    if (occurrence-- === 0) return anchorAt(text, query, hit.index);
  }
  return null;
}

// Score the adjacent context, starting at the hit and working outwards.
// The original offset breaks ties between otherwise identical passages.
export function contextScore(text: string, offset: number, anchor: Passage): number {
  let before = 0;
  let after = 0;
  while (
    before < anchor.before.length &&
    anchor.before.at(-1 - before) === text[offset - 1 - before]
  )
    before++;
  const end = offset + anchor.query.length;
  while (after < anchor.after.length && anchor.after[after] === text[end + after]) after++;
  return before + after;
}
