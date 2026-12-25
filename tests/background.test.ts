import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { NavigationRequest } from '../src/shared/types';

const request: NavigationRequest = {
  tabId: 2,
  documentId: 'test-document',
  passage: { query: 'test', offset: 0, before: '', after: ' page' },
};

async function worker() {
  vi.resetModules();
  const get = vi.fn().mockResolvedValue({ id: 2, url: 'https://site.example/', incognito: false });
  const executeScript = vi.fn().mockResolvedValue([{ result: true }]);
  const update = vi.fn().mockResolvedValue({ windowId: 5 });
  const focus = vi.fn().mockResolvedValue({});
  const addListener = vi.fn();
  vi.stubGlobal('chrome', {
    tabs: { get, update },
    windows: { update: focus },
    scripting: { executeScript },
    runtime: {
      id: 'test',
      getURL: () => 'chrome-extension://test/index.html',
      onMessage: { addListener },
    },
  });
  const { navigate } = await import('../src/browser/background');
  return { get, executeScript, update, focus, navigate, addListener };
}

describe('MV3 navigation handoff', () => {
  it('uses the original document for both injections and activates only after setup', async () => {
    const api = await worker();
    expect(await api.navigate(request)).toBe(true);
    expect(api.executeScript).toHaveBeenCalledTimes(2);
    const target = { tabId: 2, documentIds: ['test-document'] };
    expect(api.executeScript).toHaveBeenNthCalledWith(1, expect.objectContaining({ target }));
    expect(api.executeScript).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ target, args: [request.passage] }),
    );
    expect(api.executeScript.mock.invocationCallOrder[1]).toBeLessThan(
      api.update.mock.invocationCallOrder[0]!,
    );
    expect(api.focus).toHaveBeenCalledWith(5, { focused: true });
  });
  it.each([
    { incognito: true },
    { discarded: true },
    { frozen: true },
    { url: undefined },
    { url: 'chrome://settings' },
  ])('skips unsupported tabs %j', async (fields) => {
    const api = await worker();
    api.get.mockResolvedValueOnce({ url: 'https://site.example', ...fields });
    expect(await api.navigate(request)).toBe(false);
    expect(api.executeScript).not.toHaveBeenCalled();
    expect(api.update).not.toHaveBeenCalled();
  });
  it('does not switch when the destination refuses injection', async () => {
    const api = await worker();
    api.executeScript.mockRejectedValueOnce(new Error('Document gone'));
    await expect(api.navigate(request)).rejects.toThrow('Document gone');
    expect(api.update).not.toHaveBeenCalled();
  });
  it('drops a pending request after a newer choice', async () => {
    const api = await worker();
    const first = api.navigate(request);
    const second = api.navigate({ ...request, tabId: 3 });
    expect(await first).toBe(false);
    expect(await second).toBe(true);
    expect(api.update).toHaveBeenCalledExactlyOnceWith(3, { active: true });
  });
  it('registers a single popup action with the intended platform defaults', () => {
    const manifest: unknown = JSON.parse(readFileSync('public/manifest.json', 'utf8'));
    expect(manifest).toMatchObject({
      manifest_version: 3,
      action: { default_popup: 'index.html' },
      commands: {
        _execute_action: { suggested_key: { default: 'Alt+Shift+F', mac: 'MacCtrl+Shift+F' } },
      },
    });
    expect(Object.keys((manifest as chrome.runtime.ManifestV3).commands ?? {})).toEqual([
      '_execute_action',
    ]);
  });
});
