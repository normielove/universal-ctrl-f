// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activateTab } from '../src/browser/tabs';
import type { NavigationRequest } from '../src/shared/types';

const markup = readFileSync('index.html', 'utf8');
const first = { id: 4, url: 'https://first.example/', title: 'First', incognito: false };
const second = { id: 9, url: 'https://second.example/', title: 'Second', incognito: false };

function element(id: string) {
  return document.getElementById(id)!;
}

async function type(value: string) {
  const input = document.querySelector('input')!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  await vi.advanceTimersByTimeAsync(105);
}

async function launch(granted = false) {
  const api = {
    runtime: {
      sendMessage: vi.fn(async ({ tabId }: NavigationRequest) => {
        await activateTab(tabId);
        return true;
      }),
    },
    permissions: {
      contains: vi.fn().mockResolvedValue(granted),
      request: vi.fn().mockResolvedValue(false),
      remove: vi.fn().mockResolvedValue(true),
    },
    tabs: {
      query: vi
        .fn()
        .mockImplementation((filter: { active?: boolean }) =>
          Promise.resolve(filter.active ? [first] : [first, second]),
        ),
      update: vi.fn().mockResolvedValue({ windowId: 1 }),
    },
    windows: { update: vi.fn().mockResolvedValue({}) },
    scripting: { executeScript: vi.fn().mockResolvedValue([{ result: 'Sample text' }]) },
  };
  vi.stubGlobal('chrome', api);
  await import('../src/popup/main');
  await vi.advanceTimersByTimeAsync(0);
  return api;
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  document.documentElement.innerHTML = markup;
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('popup', () => {
  it('sends only a bounded anchor for the clicked occurrence in the original document', async () => {
    const api = await launch();
    vi.spyOn(window, 'close').mockImplementation(() => {});
    api.scripting.executeScript.mockResolvedValueOnce([
      { documentId: 'doc-id', result: 'First cat. Second CAT. ' + 'x'.repeat(500) },
    ]);
    await type('cat');
    element('results').querySelectorAll('mark')[1]!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.runtime.sendMessage).toHaveBeenCalledTimes(1);
    const message = api.runtime.sendMessage.mock.calls[0]![0];
    expect(message).toMatchObject({
      tabId: 4,
      documentId: 'doc-id',
      passage: { query: 'cat', offset: 18, before: 'First cat. Second ' },
    });
    expect(message.passage.after.length).toBeLessThanOrEqual(48);
    expect(message).not.toHaveProperty('text');
  });
  it('waits for a query and explicit permission, staying on the current tab after denial', async () => {
    const api = await launch();
    await type('  ');
    expect(api.scripting.executeScript).not.toHaveBeenCalled();
    expect(api.permissions.request).not.toHaveBeenCalled();
    element('access').click();
    expect(api.permissions.request).toHaveBeenCalledWith({
      origins: ['http://*/*', 'https://*/*'],
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(element('notice').textContent).toContain('declined');
    await type('sample');
    expect(api.scripting.executeScript).toHaveBeenCalledTimes(1);
    expect(element('results').textContent).toContain('First');
  });

  it('reruns a query after granting and revoking all-tab access', async () => {
    const api = await launch();
    await type('sample');
    api.permissions.request.mockResolvedValue(true);
    api.permissions.contains.mockResolvedValue(true);
    element('access').click();
    await vi.advanceTimersByTimeAsync(110);
    expect(element('results').childElementCount).toBe(2);
    api.permissions.contains.mockResolvedValue(false);
    element('access').click();
    await vi.advanceTimersByTimeAsync(110);
    expect(api.permissions.remove).toHaveBeenCalledWith({ origins: ['http://*/*', 'https://*/*'] });
    expect(element('results').childElementCount).toBe(1);
    expect(element('results').textContent).not.toContain('Second');
  });

  it('renders markup in page content as plain text', async () => {
    const api = await launch();
    api.scripting.executeScript.mockResolvedValue([{ result: '<a href="#">Sample</a> text' }]);
    await type('sAMple');
    expect(document.querySelector('mark')?.textContent).toBe('Sample');
    expect(element('results').querySelector('a')).toBeNull();
    expect(element('results').textContent).toContain('<a href="#">Sample</a>');
  });

  it('discards a late scan after clearing, then reads fresh content', async () => {
    const api = await launch();
    let finish!: (data: { result: string }[]) => void;
    api.scripting.executeScript.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await type('sample');
    expect(element('panel').className).toBe('loading');
    element('clear').click();
    finish([{ result: 'Stale sample' }]);
    await vi.advanceTimersByTimeAsync(0);
    expect(element('results').childElementCount).toBe(0);
    await type('sample');
    expect(api.scripting.executeScript).toHaveBeenCalledTimes(2);
    expect(element('results').textContent).not.toContain('Stale');
  });

  it('refreshes instead of opening a stale result after a tab closes', async () => {
    const api = await launch(true);
    await type('sample');
    api.tabs.update.mockRejectedValueOnce(new Error('No tab'));
    api.tabs.query.mockResolvedValue([first]);
    element('tab-9').click();
    await vi.advanceTimersByTimeAsync(110);
    expect(element('notice').textContent).toContain('closed');
    expect(element('results').childElementCount).toBe(1);
    expect(element('results').textContent).not.toContain('Second');
  });

  it('supports arrow key wrapping and opens the selected tab with Enter', async () => {
    const api = await launch(true);
    const close = vi.spyOn(window, 'close').mockImplementation(() => {});
    await type('sample');
    const input = element('query');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(input.getAttribute('aria-activedescendant')).toBe('tab-9');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await vi.advanceTimersByTimeAsync(0);
    expect(api.tabs.update).toHaveBeenCalledWith(9, { active: true });
    expect(close).toHaveBeenCalledOnce();
  });
});
