import type { SnippetPart, TabInfo } from '../shared/types';

export const query = document.querySelector<HTMLInputElement>('#query')!;
export const clear = document.querySelector<HTMLButtonElement>('#clear')!;
export const access = document.querySelector<HTMLButtonElement>('#access')!;
export const retry = document.querySelector<HTMLButtonElement>('#retry')!;
const panel = document.querySelector('#panel')!;
const status = document.querySelector('#status')!;
const notice = document.querySelector<HTMLElement>('#notice')!;
const message = document.querySelector<HTMLElement>('#message')!;
const heading = document.querySelector('#heading')!;
const detail = document.querySelector('#detail')!;
const results = document.querySelector('#results')!;

type Row = TabInfo & { snippet?: SnippetPart[] };

export function setScope(allTabs: boolean) {
  query.placeholder = allTabs ? 'Search across open tabs…' : 'Search the current tab…';
  access.textContent = allTabs ? 'Use current tab only' : 'Enable all tabs';
  access.title = allTabs
    ? 'Remove access to other websites'
    : 'Allow access to HTTP and HTTPS websites to search open tabs';
  access.hidden = false;
}

export function showNotice(text: string) {
  notice.hidden = !text;
  notice.textContent = text;
}

function resetList() {
  results.replaceChildren();
  query.setAttribute('aria-expanded', 'false');
  query.removeAttribute('aria-activedescendant');
}

export function showMessage(
  title: string,
  body = '',
  mode: 'intro' | 'loading' | 'error' | 'empty' = 'empty',
  summary = '',
) {
  resetList();
  panel.className = mode;
  message.hidden = false;
  heading.textContent = title;
  detail.textContent = body;
  status.textContent = summary;
  retry.hidden = mode !== 'error';
}

function label(className: string, text: string) {
  const div = document.createElement('div');
  div.className = className;
  div.textContent = text;
  div.dir = 'auto';
  return div;
}

type OpenResult = (id: number, occurrence?: number) => void;

function createRow(row: Row, open: OpenResult) {
  const option = document.createElement('div');
  option.className = 'result';
  option.id = 'tab-' + row.id;
  option.setAttribute('role', 'option');
  option.setAttribute('aria-selected', 'false');
  option.onclick = () => open(row.id);

  const letter = row.domain
    .replace(/^www\./i, '')
    .charAt(0)
    .toUpperCase();
  const icon = label('monogram', letter);
  icon.setAttribute('aria-hidden', 'true');
  const copy = label('copy', '');
  copy.append(label('title', row.title), label('domain', row.domain));
  if (row.snippet) {
    const snippet = label('snippet', '');
    let occurrence = 0;
    // Treat page text as untrusted, including the parts inside highlights.
    for (const part of row.snippet) {
      if (part.match) {
        const mark = document.createElement('mark');
        const index = occurrence++;
        mark.title = 'Go to this occurrence';
        mark.onclick = (event) => {
          event.stopPropagation();
          open(row.id, index);
        };
        mark.textContent = part.text;
        snippet.append(mark);
      } else {
        snippet.append(part.text);
      }
    }
    copy.append(snippet);
  }
  option.append(icon, copy);
  return option;
}

function select(option: Element) {
  results.querySelector('[aria-selected="true"]')?.setAttribute('aria-selected', 'false');
  option.setAttribute('aria-selected', 'true');
  query.setAttribute('aria-activedescendant', option.id);
  option.scrollIntoView({ block: 'nearest' });
}

export function moveSelection(direction: number) {
  const current = results.querySelector('[aria-selected="true"]');
  if (!current) return;
  const next =
    direction > 0
      ? (current.nextElementSibling ?? results.firstElementChild)
      : (current.previousElementSibling ?? results.lastElementChild);
  if (next) select(next);
}

export function openSelection() {
  results.querySelector<HTMLElement>('[aria-selected="true"]')?.click();
}

export function showRows(rows: Row[], summary: string, open: OpenResult) {
  panel.className = '';
  message.hidden = true;
  status.textContent = summary;
  results.replaceChildren(...rows.map((row) => createRow(row, open)));
  query.setAttribute('aria-expanded', 'true');
  if (results.firstElementChild) select(results.firstElementChild);
}
