import type { Passage } from '../shared/types';
import { normalizeWhitespace } from '../utils/text';
import { paintMatches } from './highlights';
import { currentAnchor, findMatches } from './matches';
import { centerMatch } from './scroll';
import { createToolbar, isEditable } from './toolbar';

export function startNavigation(passage: Passage, onClose?: () => void) {
  const query = normalizeWhitespace(passage.query);
  if (!query || query.length > 256 || !document.body || document.designMode === 'on') return null;
  const events = new AbortController();
  let state = findMatches({ ...passage, query });
  const toolbar = createToolbar(query, move, close);
  let highlights = paintMatches(state.matches, toolbar.layer);
  let pending: number | undefined;
  let dirty = false;
  let frame = 0;
  const observer = new MutationObserver(() => {
    if (!toolbar.host.isConnected) {
      close();
      return;
    }
    dirty = true;
    window.clearTimeout(pending);
    if (!document.hidden) pending = window.setTimeout(refresh, 220);
  });

  function render(scroll: boolean) {
    highlights.select(state.index);
    toolbar.update(state.index, state.matches.length);
    if (!scroll) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (dirty || observer.takeRecords().length) refresh();
      const match = state.matches[state.index];
      if (match) centerMatch(match);
    });
  }

  function refresh() {
    window.clearTimeout(pending);
    pending = undefined;
    dirty = false;
    const anchor = currentAnchor(state, { ...passage, query });
    state = findMatches(anchor);
    highlights.remove();
    highlights = paintMatches(state.matches, toolbar.layer);
    // Background DOM changes should not pull a reader away from their position.
    render(false);
  }

  function move(step: number) {
    if (dirty || observer.takeRecords().length) refresh();
    const size = state.matches.length;
    if (!size) return;
    state.index = (state.index + step + size) % size;
    render(true);
  }

  function close() {
    if (events.signal.aborted) return;
    events.abort();
    observer.disconnect();
    window.clearTimeout(pending);
    cancelAnimationFrame(frame);
    highlights.remove();
    toolbar.remove();
    onClose?.();
  }

  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [
      'class',
      'style',
      'hidden',
      'open',
      'inert',
      'aria-hidden',
      'contenteditable',
      'role',
    ],
  });
  const { signal } = events;
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) window.clearTimeout(pending);
      else if (dirty) refresh();
    },
    { signal },
  );
  window.addEventListener('pagehide', close, { signal, once: true });
  window.addEventListener(
    'keydown',
    (event) => {
      if (
        event.key === 'Escape' &&
        !event.isComposing &&
        !event.defaultPrevented &&
        !event.metaKey &&
        !event.altKey &&
        !event.ctrlKey &&
        !isEditable(document.activeElement)
      )
        close();
    },
    { signal },
  );
  render(true);
  toolbar.focus();
  return { close, move, host: toolbar.host };
}
