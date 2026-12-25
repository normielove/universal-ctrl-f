import css from './toolbar.css?inline';

function icon(path: string) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(ns, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

function control(name: string, path: string, action: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.title = name;
  button.setAttribute('aria-label', name);
  button.append(icon(path));
  button.onclick = action;
  return button;
}

export function createToolbar(query: string, move: (step: number) => void, close: () => void) {
  const host = document.createElement('div');
  host.setAttribute('data-universal-ctrl-f', '');
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = css;
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  const bar = document.createElement('div');
  bar.className = 'bar';
  bar.tabIndex = 0;
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Find on page');
  bar.setAttribute('aria-keyshortcuts', 'Enter Shift+Enter Escape');
  const label = document.createElement('span');
  label.dir = 'auto';
  label.className = 'query';
  label.textContent = query;
  label.title = query;
  const counter = document.createElement('output');
  counter.setAttribute('aria-live', 'polite');
  counter.setAttribute('aria-atomic', 'true');
  const previous = control('Previous match (Shift+Enter)', 'm6 15 6-6 6 6', () => move(-1));
  const next = control('Next match (Enter)', 'm6 9 6 6 6-6', () => move(1));
  const divider = document.createElement('span');
  divider.className = 'divider';
  const dismiss = control('Close (Escape)', 'M6 6l12 12M6 18 18 6', close);
  bar.append(
    icon('M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5'),
    label,
    counter,
    previous,
    next,
    divider,
    dismiss,
  );
  shadow.append(style, layer, bar);
  document.documentElement.append(host);

  bar.onkeydown = (event) => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    // Preserve native activation for a button reached with the Tab key.
    if (event.key === 'Enter' && event.target instanceof HTMLButtonElement && !event.shiftKey) {
      event.stopPropagation();
      return;
    }
    if (event.key === 'Escape' || event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') close();
      else move(event.shiftKey ? -1 : 1);
    }
  };
  bar.onclick = (event) => {
    event.stopPropagation();
    if (host.isConnected) bar.focus({ preventScroll: true });
  };

  return {
    host,
    layer,
    focus() {
      if (!isEditable(document.activeElement)) bar.focus({ preventScroll: true });
    },
    update(index: number, total: number) {
      counter.textContent = total ? index + 1 + ' / ' + total : 'No matches';
      counter.setAttribute(
        'aria-label',
        total ? 'Match ' + (index + 1) + ' of ' + total : 'No matches left on this page',
      );
      previous.disabled = next.disabled = total === 0;
    },
    remove() {
      bar.onclick = null;
      bar.onkeydown = null;
      previous.onclick = next.onclick = dismiss.onclick = null;
      host.remove();
    },
  };
}

export function isEditable(element: Element | null) {
  return (
    element instanceof HTMLElement &&
    (element.isContentEditable ||
      !!element.closest(
        'input, textarea, select, [contenteditable], [role="textbox"], [role="searchbox"], [role="combobox"]',
      ))
  );
}
