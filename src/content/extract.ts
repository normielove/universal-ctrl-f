// Chrome serializes this function for isolated execution in the page's main frame.
// Keep all runtime dependencies inside it and never change the page's DOM.
export function extractPageText(
  record?: (node: Text, start: number, end: number, rawStart: number) => void,
): string {
  const root = document.body;
  if (!root || document.designMode === 'on' || root.isContentEditable) return '';

  const exclude = [
    'script',
    'style',
    'noscript',
    'template',
    'iframe',
    'object',
    'canvas',
    'svg',
    'input',
    'textarea',
    'select',
    'option',
    'datalist',
    'button',
    'output',
    '[contenteditable]:not([contenteditable="false" i])',
    '[role="textbox" i]',
    '[role="searchbox" i]',
    '[role="combobox" i]',
    '[hidden]',
    '[inert]',
    '[aria-hidden="true" i]',
    '[data-universal-ctrl-f]',
  ].join(',');

  const chunks: string[] = [];
  let length = 0;
  let space = false;
  // A null marker separates blocks on exit. Inline text like <b>book</b>mark
  // stays joined. Iteration avoids overflowing the call stack on deeply nested pages.
  const pending: (Node | null)[] = [root];
  while (pending.length) {
    const node = pending.pop();
    if (!node) {
      space = true;
      continue;
    }
    if (node instanceof Text) {
      // Each run maps 1:1 to raw UTF-16 offsets. A block break or a gap
      // between runs contributes exactly one synthetic space.
      const raw = node.data;
      let end = 0;
      for (const run of raw.matchAll(/\S+(?: \S+)*/gu)) {
        if (length && (space || run.index > end)) {
          chunks.push(' ');
          length++;
        }
        chunks.push(run[0]);
        record?.(node, length, length + run[0].length, run.index);
        length += run[0].length;
        end = run.index + run[0].length;
        space = false;
      }
      if (end < raw.length) space = true;
      continue;
    }
    if (!(node instanceof Element) || node.matches(exclude)) continue;

    const style = getComputedStyle(node);
    const masking = style.getPropertyValue('-webkit-text-security');
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.visibility === 'collapse' ||
      style.contentVisibility === 'hidden' ||
      style.opacity === '0' ||
      (masking && masking !== 'none')
    ) {
      continue;
    }

    if (
      node.tagName === 'BR' ||
      (style.display && !['inline', 'contents'].includes(style.display))
    ) {
      space = true;
      pending.push(null);
    }
    const closed = node.tagName === 'DETAILS' && !node.hasAttribute('open');
    for (let child = node.lastChild; child; child = child.previousSibling) {
      if (closed && child.nodeName !== 'SUMMARY') continue;
      pending.push(child);
    }
  }
  return chunks.join('');
}
