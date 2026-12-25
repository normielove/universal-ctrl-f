// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { extractPageText } from '../src/content/extract';
import { findMatches, liveRange } from '../src/content/matches';
import { locatePassage } from '../src/search/passage';

function locate(query: string, occurrence = 0) {
  return locatePassage(extractPageText(), query, occurrence)!;
}

afterEach(() => document.body.replaceChildren());

describe('normalized text to DOM locations', () => {
  it('maps the requested occurrence to the correct text offsets across elements', () => {
    document.body.innerHTML = '<p>NEW YORK</p><p>before <b>New</b>\n  <i>  York</i> after</p>';
    const state = findMatches(locate(' new   york ', 1));
    expect(state.matches).toHaveLength(2);
    expect(state.index).toBe(1);
    const parts = state.matches[1]!.ranges;
    expect(parts.map((part) => liveRange(part).toString())).toEqual(['New', 'York']);
    expect(parts[1]?.startOffset).toBe(2);
    expect(parts[1]?.startContainer).toBe(document.querySelector('i')?.firstChild);
  });
  it('keeps raw offsets after tabs, nonbreaking spaces, emoji and inline fragments', () => {
    document.body.innerHTML = '<p>🌍\t  a&nbsp; word <b>bo</b>ok<br>mark</p>';
    const state = findMatches(locate('word BOOK mark'));
    expect(state.text).toBe('🌍 a word book mark');
    expect(state.matches[0]?.ranges.map((r) => liveRange(r).toString())).toEqual([
      'word',
      'bo',
      'ok',
      'mark',
    ]);
  });
  it('counts non-overlapping adjacent matches and escapes query syntax', () => {
    document.body.textContent = 'C++c++c++ C--';
    const state = findMatches(locate('c++', 2));
    expect(state.index).toBe(2);
    expect(state.matches.map((hit) => hit.offset)).toEqual([0, 3, 6]);
  });
  it('uses surrounding text to stay with the selected passage after an insertion', () => {
    document.body.innerHTML = '<p>A red apple</p><p>B red berry</p>';
    const passage = locate('red', 1);
    document.body.prepend('Extra red text with more words. ');
    const state = findMatches(passage);
    expect(state.index).toBe(2);
    expect(state.matches[2]?.ranges[0]?.startContainer.parentElement?.textContent).toBe(
      'B red berry',
    );
  });
  it('never paints across excluded content, including a toolbar host', () => {
    document.body.innerHTML =
      '<p>fo<span contenteditable>private</span><input value="foo"><i hidden>foo</i><b data-universal-ctrl-f>foo</b>o</p>';
    const state = findMatches(locate('foo'));
    expect(state.matches).toHaveLength(1);
    expect(state.matches[0]?.ranges.map((r) => liveRange(r).toString())).toEqual(['fo', 'o']);
  });
  it('finds the last match in a document exceeding one million characters', () => {
    const prefix = 'abc '.repeat(300000);
    document.body.textContent = prefix + 'final target';
    const state = findMatches(locate('FINAL TARGET'));
    expect(state.matches[0]?.offset).toBe(prefix.length);
    expect(liveRange(state.matches[0]!.ranges[0]!).toString()).toBe('final target');
  });
  it('returns no selection if the passage disappeared', () => {
    document.body.textContent = 'Known';
    const passage = locate('known');
    document.body.textContent = 'Changed';
    expect(findMatches(passage)).toMatchObject({ matches: [], index: -1 });
  });
  it('rejects blank, overlong, missing and invalid occurrence requests', () => {
    for (const query of ['', '   ', '\n', 't'.repeat(257), 'gone'])
      expect(locatePassage('test', query)).toBeNull();
    for (const i of [-1, 0.5, Number.NaN, 2]) expect(locatePassage('test', 'test', i)).toBeNull();
  });
});
