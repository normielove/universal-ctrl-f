import { anchorAt, contextScore } from '../search/passage';
import type { Passage } from '../shared/types';
import { literalPattern, normalizeWhitespace } from '../utils/text';
import { extractPageText } from './extract';

interface Run {
  node: Text;
  start: number;
  end: number;
  rawStart: number;
}

export interface Occurrence {
  offset: number;
  ranges: StaticRange[];
}

export function findMatches(anchor: Passage) {
  const query = normalizeWhitespace(anchor.query);
  const matches: Occurrence[] = [];
  let index = -1;
  if (!query || query.length > 256) return { matches, index, text: '' };
  const runs: Run[] = [];
  const text = extractPageText((node, start, end, rawStart) =>
    runs.push({ node, start, end, rawStart }),
  );
  const target = { ...anchor, query };
  let best = -1;
  let distance = Infinity;
  let cursor = 0;
  // Both streams are ordered. Advance over each run once and split a
  // cross-node hit so skipped controls never fall inside a painted range.
  for (const hit of text.matchAll(literalPattern(query))) {
    const offset = hit.index;
    const end = offset + hit[0].length;
    const ranges: StaticRange[] = [];
    while (cursor < runs.length && runs[cursor]!.end <= offset) cursor++;
    for (let i = cursor; i < runs.length && runs[i]!.start < end; i++) {
      const run = runs[i]!;
      const startOffset = run.rawStart + Math.max(0, offset - run.start);
      const endOffset = run.rawStart + Math.min(run.end, end) - run.start;
      ranges.push(
        new StaticRange({
          startContainer: run.node,
          startOffset,
          endContainer: run.node,
          endOffset,
        }),
      );
    }
    const score = contextScore(text, offset, target);
    const delta = Math.abs(anchor.offset - offset);
    if (score > best || (score === best && delta < distance)) {
      best = score;
      distance = delta;
      index = matches.length;
    }
    matches.push({ offset, ranges });
  }
  return { matches, index, text };
}

export function currentAnchor(state: ReturnType<typeof findMatches>, previous: Passage) {
  const match = state.matches[state.index];
  return match ? anchorAt(state.text, previous.query, match.offset) : previous;
}

export function liveRange(part: StaticRange) {
  const range = document.createRange();
  range.setStart(part.startContainer, part.startOffset);
  range.setEnd(part.endContainer, part.endOffset);
  return range;
}
