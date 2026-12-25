import { afterEach, describe, expect, it, vi } from 'vitest';
import { activateTab, listTabs, readPages } from '../src/browser/tabs';
import { extractPageText } from '../src/content/extract';

const tab = {
  id: 10,
  title: 'Guide',
  url: 'https://docs.example/secret?key=value',
  incognito: false,
};
const info = { id: 10, title: 'Guide', domain: 'docs.example' };
afterEach(() => {
  vi.useRealTimers();
});

describe('tab access', () => {
  it('only requests the current tab by default and discards paths and query strings', async () => {
    const query = vi.fn().mockResolvedValue([tab]);
    vi.stubGlobal('chrome', { tabs: { query } });
    expect(await listTabs(false)).toEqual({ tabs: [info], skipped: 0 });
    expect(query).toHaveBeenCalledWith({ active: true, currentWindow: true });
  });

  it('excludes private tabs entirely and counts other inaccessible pages', async () => {
    const query = vi
      .fn()
      .mockResolvedValue([
        tab,
        { ...tab, incognito: true },
        { ...tab, discarded: true },
        { ...tab, frozen: true },
        { ...tab, url: 'chrome://settings' },
        { ...tab, url: 'file:///sample.txt' },
        { ...tab, url: 'https://chromewebstore.google.com/' },
        { ...tab, url: undefined },
        { ...tab, id: undefined },
        { ...tab, url: 'bad url' },
      ]);
    vi.stubGlobal('chrome', { tabs: { query } });
    expect(await listTabs(true)).toEqual({ tabs: [info], skipped: 8 });
    expect(query).toHaveBeenCalledWith({});
  });

  it('preserves successful pages when access fails or tabs close', async () => {
    const executeScript = vi
      .fn()
      .mockRejectedValueOnce(new Error('Tab closed'))
      .mockResolvedValueOnce([{ result: 'Page text' }])
      .mockResolvedValueOnce([]);
    vi.stubGlobal('chrome', { scripting: { executeScript } });
    const pages = await readPages(
      [{ ...info, id: 2 }, info, { ...info, id: 3 }],
      new AbortController().signal,
    );
    expect(pages).toEqual([{ ...info, text: 'Page text' }]);
    expect(executeScript).toHaveBeenCalledWith({ target: { tabId: 10 }, func: extractPageText });
  });

  it('does not let an unresponsive page block completion', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('chrome', { scripting: { executeScript: () => new Promise(() => {}) } });
    const pages = readPages([info], new AbortController().signal);
    await vi.advanceTimersByTimeAsync(3501);
    expect(await pages).toEqual([]);
  });

  it('stops scheduling tabs when a search is cleared', async () => {
    const executeScript = vi.fn().mockResolvedValue([{ result: 'stale' }]);
    vi.stubGlobal('chrome', { scripting: { executeScript } });
    const controller = new AbortController();
    const pages = readPages(
      Array.from({ length: 9 }, (_, id) => ({ ...info, id })),
      controller.signal,
    );
    controller.abort();
    expect(await pages).toEqual([]);
    expect(executeScript).toHaveBeenCalledTimes(4);
  });

  it('focuses the destination window even if the tab moved', async () => {
    const update = vi.fn().mockResolvedValue({ windowId: 42 });
    const focus = vi.fn();
    vi.stubGlobal('chrome', { tabs: { update }, windows: { update: focus } });
    await activateTab(10);
    expect(update).toHaveBeenCalledWith(10, { active: true });
    expect(focus).toHaveBeenCalledWith(42, { focused: true });
  });
});
