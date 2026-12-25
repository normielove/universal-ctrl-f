import { liveRange, type Occurrence } from './matches';

function nativeHighlights(matches: Occurrence[]) {
  const registry = CSS.highlights;
  const name = 'ucf-' + Math.random().toString(36).slice(2);
  const activeName = name + '-active';
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(
    '::highlight(' +
      name +
      '){background-color:#ffe38a;color:#241a04;text-shadow:none}' +
      '::highlight(' +
      activeName +
      '){background-color:#6544df;color:#fff;text-shadow:none}',
  );
  const all = new Highlight();
  const active = new Highlight();
  active.priority = 1;
  for (const match of matches) for (const range of match.ranges) all.add(range);
  function remove() {
    registry.delete(name);
    registry.delete(activeName);
    if (document.adoptedStyleSheets.includes(sheet)) {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((entry) => entry !== sheet);
    }
  }
  try {
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    registry.set(name, all);
    registry.set(activeName, active);
  } catch (error) {
    remove();
    throw error;
  }
  return {
    select(index: number) {
      active.clear();
      for (const range of matches[index]?.ranges ?? []) active.add(range);
    },
    remove,
  };
}

// Older renderers can paint rectangles without splitting text nodes, modifying
// the page's selection or attaching handlers to individual words.
function overlays(matches: Occurrence[], layer: HTMLElement) {
  const events = new AbortController();
  let selected = -1;
  let frame = 0;
  function draw() {
    frame = 0;
    const boxes = document.createDocumentFragment();
    matches.forEach((match, index) => {
      for (const part of match.ranges) {
        if (
          !part.startContainer.isConnected ||
          part.endOffset > (part.endContainer.nodeValue?.length ?? 0)
        )
          continue;
        const range = liveRange(part);
        for (const rect of range.getClientRects?.() ?? []) {
          if (rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth)
            continue;
          const box = document.createElement('div');
          box.className = index === selected ? 'box active' : 'box';
          Object.assign(box.style, {
            left: rect.left + 'px',
            top: rect.top + 'px',
            width: rect.width + 'px',
            height: rect.height + 'px',
          });
          boxes.append(box);
        }
      }
    });
    layer.replaceChildren(boxes);
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  window.addEventListener('scroll', schedule, {
    capture: true,
    passive: true,
    signal: events.signal,
  });
  window.addEventListener('resize', schedule, { signal: events.signal });
  return {
    select(index: number) {
      selected = index;
      schedule();
    },
    remove() {
      events.abort();
      cancelAnimationFrame(frame);
      layer.replaceChildren();
    },
  };
}

export function paintMatches(matches: Occurrence[], layer: HTMLElement) {
  if (
    typeof Highlight !== 'undefined' &&
    globalThis.CSS?.highlights &&
    document.adoptedStyleSheets
  ) {
    try {
      return nativeHighlights(matches);
    } catch {
      // A renderer may expose the API while rejecting constructed stylesheets.
    }
  }
  return overlays(matches, layer);
}
