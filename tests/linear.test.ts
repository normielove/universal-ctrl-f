import { describe, expect, it } from 'vitest';
import { searchPages } from '../src/search/linear';
import type { PageDocument } from '../src/shared/types';

function page(text: string, id = 1): PageDocument {
  return { id, title: 'Search guide', domain: 'docs.example', text };
}

function snippet(text: string, term: string) {
  return searchPages([page(text)], term)[0]?.snippet ?? [];
}

describe('searchPages', () => {
  it.each(['', '  ', '\t\n'])('ignores a blank query (%j)', (query) => {
    expect(searchPages([page('Hello world')], query)).toEqual([]);
  });

  it('matches only page contents and handles an empty corpus', () => {
    expect(searchPages([], 'test')).toEqual([]);
    expect(searchPages([page(''), page('unrelated', 2)], 'Search guide')).toEqual([]);
    expect(searchPages([page('Hello')], 'docs.example')).toEqual([]);
  });

  it('preserves document order and returns only matching snippets, without mutating pages', () => {
    const pages = [page('First cat.', 9), page('Dog', 5), page('CAT', 2)];
    const before = structuredClone(pages);
    const hits = searchPages(pages, 'cat');
    expect(hits.map(({ id }) => id)).toEqual([9, 2]);
    expect(hits[0]).toEqual({
      id: 9,
      title: 'Search guide',
      domain: 'docs.example',
      snippet: [
        { text: 'First ', match: false },
        { text: 'cat', match: true },
        { text: '.', match: false },
      ],
    });
    expect(pages).toEqual(before);
  });

  it('highlights repeated and adjacent substrings with original capitalization', () => {
    const parts = snippet('ABab aBout Ab', 'ab');
    expect(parts.filter((p) => p.match).map((p) => p.text)).toEqual(['AB', 'ab', 'aB', 'Ab']);
    expect(parts.map((p) => p.text).join('')).toBe('ABab aBout Ab');
  });

  it('normalizes whitespace but requires a contiguous phrase', () => {
    expect(snippet('New\n\tYork', '  new    york ')).toEqual([{ text: 'New York', match: true }]);
    expect(snippet('New South York', 'new york')).toEqual([]);
  });

  it.each(['C++', '[a-z]', 'a.b', '(a+)+$', 'a|b', '\\', '^$*?{}'])(
    'matches %s literally',
    (term) => {
      expect(snippet('abc aaaaa dog', term)).toEqual([]);
      expect(snippet(term, term)).toEqual([{ text: term, match: true }]);
    },
  );

  it('keeps offsets aligned after Unicode characters and uses case-insensitive matching', () => {
    expect(snippet('İ 🌏 Café', 'CAFÉ')).toEqual([
      { text: 'İ 🌏 ', match: false },
      { text: 'Café', match: true },
    ]);
  });

  it('bounds long context on both sides without splitting surrogate pairs', () => {
    const text = '🚀'.repeat(200) + 'aNeedleB' + '🚀'.repeat(200);
    const parts = snippet(text, 'needle');
    const context = parts.map((p) => p.text).join('');
    expect(context).toMatch(/^…🚀+aNeedleB🚀+…$/u);
    expect(context.length).toBeLessThan(170);
  });

  it('keeps long matches and excludes synthetic ellipses from highlights', () => {
    const term = 'x'.repeat(220);
    expect(snippet(term, term)).toEqual([{ text: term, match: true }]);
    const parts = snippet('a'.repeat(200) + '…' + 'a'.repeat(200), '…');
    expect(parts.filter((part) => part.match)).toEqual([{ text: '…', match: true }]);
  });
});
