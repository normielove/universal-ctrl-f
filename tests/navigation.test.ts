// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { anchorAt } from '../src/search/passage';
import { startNavigation } from '../src/content/navigation';
import '../src/content/page';

const passage = anchorAt('one one one', 'one', 4);
let root: ShadowRoot;
const bar = () => root.querySelector<HTMLElement>('[role=toolbar]')!;
const counter = () => root.querySelector('output')!.textContent;
function press(key: string, shiftKey = false) {
  bar().dispatchEvent(
    new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, composed: true }),
  );
}
function start() {
  const attach = vi.spyOn(Element.prototype, 'attachShadow');
  expect(globalThis.__ucfOpen?.(passage)).toBe(true);
  const result = attach.mock.results.at(-1);
  if (result?.type !== 'return') throw new Error('Toolbar was not attached');
  root = result.value;
  attach.mockRestore();
}
beforeEach(() => {
  document.body.innerHTML = '<p>one one one</p><input type="text">';
  vi.useFakeTimers();
});
afterEach(() => {
  globalThis.__ucfClose?.();
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('in-page navigation', () => {
  it('supports circular forward and reverse navigation with keys and controls', () => {
    start();
    expect(counter()).toBe('2 / 3');
    press('Enter');
    expect(counter()).toBe('3 / 3');
    press('Enter');
    expect(counter()).toBe('1 / 3');
    press('Enter', true);
    expect(counter()).toBe('3 / 3');
    root.querySelector('button')!.click();
    expect(counter()).toBe('2 / 3');
    root.querySelectorAll('button')[1]!.click();
    expect(counter()).toBe('3 / 3');
    press('Escape');
    expect(root.host.isConnected).toBe(false);
    expect(globalThis.__ucfClose).toBeUndefined();
  });
  it('replaces previous sessions and leaves site nodes and listeners intact', () => {
    const original = document.body.firstElementChild!;
    const listener = vi.fn();
    original.addEventListener('click', listener);
    start();
    const old = root.host;
    start();
    expect(old.isConnected).toBe(false);
    expect(document.querySelectorAll('[data-universal-ctrl-f]')).toHaveLength(1);
    root.querySelectorAll('button')[2]!.click();
    expect(document.querySelector('[data-universal-ctrl-f]')).toBeNull();
    document.querySelector('p')!.click();
    expect(listener).toHaveBeenCalledOnce();
    expect(document.querySelector('p')).toBe(original);
  });
  it('does not hijack typing or Escape in an editable field', () => {
    const field = document.querySelector('input')!;
    field.focus();
    start();
    expect(document.activeElement).toBe(field);
    for (const key of ['Enter', 'Escape']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      expect(field.dispatchEvent(event)).toBe(true);
    }
    expect(counter()).toBe('2 / 3');
    expect(root.host.isConnected).toBe(true);
  });
  it('updates counts after mutations and disables controls while no matches remain', async () => {
    start();
    document.querySelector('p')!.textContent = 'missing';
    await vi.advanceTimersByTimeAsync(250);
    expect(counter()).toBe('No matches');
    expect(root.querySelector('button')?.disabled).toBe(true);
    document.querySelector('p')!.textContent = 'one';
    await vi.advanceTimersByTimeAsync(250);
    expect(counter()).toBe('1 / 1');
    expect(root.querySelector('button')?.disabled).toBe(false);
  });
  it('refreshes a stale selection before navigating and cancels work on pagehide', async () => {
    start();
    document.querySelector('p')!.textContent = 'one';
    press('Enter');
    expect(counter()).toBe('1 / 1');
    window.dispatchEvent(new Event('pagehide'));
    await vi.advanceTimersByTimeAsync(300);
    expect(root.host.isConnected).toBe(false);
    expect(globalThis.__ucfClose).toBeUndefined();
  });
  it('preserves site highlights and styles when replacing and closing the session', () => {
    const registry = new Map<string, Set<StaticRange>>();
    const siteHighlight = new Set<StaticRange>();
    registry.set('site', siteHighlight);
    const existing = new CSSStyleSheet();
    Object.defineProperty(document, 'adoptedStyleSheets', {
      configurable: true,
      writable: true,
      value: [existing],
    });
    vi.stubGlobal('CSS', { highlights: registry });
    vi.stubGlobal('Highlight', Set);
    vi.stubGlobal(
      'CSSStyleSheet',
      class {
        replaceSync() {}
      },
    );
    start();
    expect([...registry.values()].map((set) => set.size)).toEqual([0, 3, 1]);
    const active = [...registry.values()][2]!;
    expect([...active][0]?.startOffset).toBe(4);
    press('Enter');
    expect([...active][0]?.startOffset).toBe(8);
    start();
    expect(registry.size).toBe(3);
    press('Escape');
    expect(registry).toEqual(new Map([['site', siteHighlight]]));
    expect(document.adoptedStyleSheets).toEqual([existing]);
    Reflect.deleteProperty(document, 'adoptedStyleSheets');
  });
  it('paints and removes fallback rectangles without rewriting the page', async () => {
    vi.stubGlobal('Highlight', undefined);
    const rects = () => [new DOMRect(20, 30, 40, 15)];
    Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: rects });
    vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
    const initial = document.body.innerHTML;
    try {
      start();
      await vi.advanceTimersByTimeAsync(30);
      expect(root.querySelectorAll('.box')).toHaveLength(3);
      expect(root.querySelectorAll('.active')).toHaveLength(1);
      press('Escape');
      window.dispatchEvent(new Event('resize'));
      await vi.advanceTimersByTimeAsync(35);
      expect(root.querySelector('.box')).toBeNull();
      expect(document.body.innerHTML).toBe(initial);
    } finally {
      Reflect.deleteProperty(Range.prototype, 'getClientRects');
    }
  });
  it('rejects invalid requests without mounting a toolbar', () => {
    expect(startNavigation({ ...passage, query: ' \t ' })).toBeNull();
    expect(startNavigation({ ...passage, query: 'x'.repeat(257) })).toBeNull();
    expect(document.querySelector('[data-universal-ctrl-f]')).toBeNull();
  });
});
