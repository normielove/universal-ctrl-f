import { searchPages } from '../src/search/linear';
import { literalPattern, normalizeWhitespace } from '../src/utils/text';
import { samples } from './samples';

const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const input = get<HTMLInputElement>('#query');
const tabs = get('#tabs');
const list = get('#results');
const page = get('#page');
const prev = get<HTMLButtonElement>('#prev');
const next = get<HTMLButtonElement>('#next-hit');
const suggestions = document.querySelectorAll<HTMLButtonElement>('.suggestions button');
let selected = 0;
let current = 0;
let marked: HTMLElement[][] = [];

function symbol(id: string) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#' + id);
  svg.append(use);
  return svg;
}

function move(index: number) {
  const size = marked.length;
  prev.disabled = next.disabled = size < 2;
  get('#counter').textContent = size ? ((index + size) % size) + 1 + ' / ' + size : 'No matches';
  if (!size) return;
  marked[current]?.forEach((mark) => mark.classList.remove('active'));
  current = (index + size) % size;
  const parts = marked[current]!;
  parts.forEach((mark) => mark.classList.add('active'));
  const first = parts[0]!;
  // Scroll just the simulated page, leaving the visitor's viewport in place.
  page.scrollTop +=
    first.getBoundingClientRect().top -
    page.getBoundingClientRect().top -
    page.clientHeight / 2 +
    first.offsetHeight / 2;
}

function read(id: number, occurrence = 0) {
  selected = id;
  const sample = samples[id]!;
  const term = normalizeWhitespace(input.value);
  const hits = term ? Array.from(sample.text.matchAll(literalPattern(term))) : [];
  marked = hits.map(() => []);
  current = 0;
  let offset = 0,
    hit = 0;
  const article = document.createDocumentFragment();
  for (const block of sample.blocks) {
    const node = document.createElement(block.tag);
    const end = offset + block.text.length;
    let cursor = offset;
    // Match the concatenated article so a phrase can span adjacent blocks.
    while (hit < hits.length && hits[hit]!.index < end) {
      const match = hits[hit]!;
      const stop = match.index + match[0].length;
      const start = Math.max(match.index, offset);
      node.append(sample.text.slice(cursor, start));
      const mark = document.createElement('mark');
      cursor = Math.min(stop, end);
      mark.textContent = sample.text.slice(start, cursor);
      marked[hit]!.push(mark);
      node.append(mark);
      if (stop > end) break;
      hit++;
    }
    node.append(sample.text.slice(cursor, end));
    article.append(node);
    offset = end + 1;
  }
  get('#domain').textContent = sample.domain;
  page.replaceChildren(article);
  page.scrollTop = 0;
  get('#controls').hidden = !term;
  move(occurrence);
  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((button) => {
    button.setAttribute('aria-pressed', String(Number(button.dataset.tab) === selected));
  });
  const tab = tabs.children[id] as HTMLElement;
  if (
    tab.offsetLeft < tabs.scrollLeft ||
    tab.offsetLeft + tab.offsetWidth > tabs.scrollLeft + tabs.clientWidth
  ) {
    tabs.scrollLeft = tab.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2;
  }
}

function sampleButton(id: number) {
  const button = document.createElement('button');
  button.dataset.tab = String(id);
  button.append(symbol(samples[id]!.icon));
  button.onclick = () => read(id);
  return button;
}

for (const sample of samples) {
  const tab = sampleButton(sample.id);
  tab.append(sample.label);
  tabs.append(tab);
}

function search() {
  const term = normalizeWhitespace(input.value);
  get('#clear').hidden = !input.value;
  const results = searchPages(samples, term);
  const rows = term
    ? results
    : samples.map(({ id, title, domain }) => ({ id, title, domain, snippet: [] }));
  suggestions.forEach((button) =>
    button.setAttribute(
      'aria-pressed',
      String(button.textContent.toLowerCase() === term.toLowerCase()),
    ),
  );
  get('#summary').textContent = term
    ? rows.length + (rows.length === 1 ? ' matching tab' : ' matching tabs')
    : 'All sample tabs';
  list.replaceChildren();
  for (const row of rows) {
    const option = sampleButton(row.id);
    const copy = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = row.title;
    const domain = document.createElement('small');
    domain.textContent = row.domain;
    copy.append(title, domain);
    if (row.snippet.length) {
      const snippet = document.createElement('span');
      let count = 0;
      for (const part of row.snippet) {
        if (!part.match) {
          snippet.append(part.text);
          continue;
        }
        const mark = document.createElement('mark');
        mark.textContent = part.text;
        const occurrence = count++;
        mark.onclick = (event) => {
          event.stopPropagation();
          read(row.id, occurrence);
        };
        snippet.append(mark);
      }
      copy.append(snippet);
    }
    option.append(copy);
    list.append(option);
  }
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.textContent = 'No matching text. Try a shorter phrase or choose an example above.';
    list.append(empty);
  }
  list.scrollTop = 0;
  read(rows[0]?.id ?? selected);
}

function setQuery(value: string) {
  input.value = value;
  search();
  input.focus({ preventScroll: true });
}

input.oninput = search;
input.onkeydown = (event) => {
  if (event.isComposing) return;
  if (event.key === 'Escape') setQuery('');
  if (event.key === 'Enter') {
    move(current + (event.shiftKey ? -1 : 1));
    event.preventDefault();
  }
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault();
    const options = Array.from(list.querySelectorAll('button'));
    if (!options.length) return;
    const index = options.findIndex((b) => Number(b.dataset.tab) === selected);
    const option =
      options[(index + (event.key === 'ArrowUp' ? -1 : 1) + options.length) % options.length]!;
    option.click();
    if (
      option.offsetTop < list.scrollTop ||
      option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight
    )
      list.scrollTop = option.offsetTop;
  }
};
suggestions.forEach((button) => (button.onclick = () => setQuery(button.textContent)));
get('#clear').onclick = () => setQuery('');
prev.onclick = () => move(current - 1);
next.onclick = () => move(current + 1);
page.onkeydown = (event) => {
  if (event.key === 'Enter') move(current + (event.shiftKey ? -1 : 1));
  if (event.key === 'Escape') setQuery('');
};
search();

const gallery = document.querySelectorAll<HTMLButtonElement>('.gallery-tabs button');
gallery.forEach(
  (button, index) =>
    (button.onclick = () => {
      gallery.forEach((tab) => tab.setAttribute('aria-pressed', String(tab === button)));
      document
        .querySelectorAll<HTMLImageElement>('.shots img')
        .forEach((image, i) => (image.hidden = i !== index));
    }),
);

const menu = get('.mobile-menu');
function menuState(open: boolean) {
  menu.setAttribute('aria-expanded', String(open));
  get('#links').classList.toggle('open', open);
}
menu.onclick = () => {
  const opening = menu.getAttribute('aria-expanded') !== 'true';
  menuState(opening);
  if (opening) get('#links a').focus({ preventScroll: true });
};
document.addEventListener('focusin', (event) => {
  if (!(event.target as Element).closest('#links, .mobile-menu')) menuState(false);
});
document.addEventListener('click', (event) => {
  if (!menu.contains(event.target as Node)) menuState(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    menuState(false);
    menu.focus();
  }
});
