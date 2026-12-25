// Chrome serializes this function for isolated execution in the page's main frame.
// Keep all runtime dependencies inside it and never change the page's DOM.
export function extractPageText(): string {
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
  ].join(',');

  const chunks: string[] = [];
  // A null marker separates blocks on exit. Inline text like <b>book</b>mark
  // stays joined. Iteration avoids overflowing the call stack on deeply nested pages.
  const pending: (Node | null)[] = [root];
  while (pending.length) {
    const node = pending.pop();
    if (!node) {
      chunks.push(' ');
      continue;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      chunks.push(node.nodeValue ?? '');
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
      chunks.push(' ');
      pending.push(null);
    }
    const closed = node.tagName === 'DETAILS' && !node.hasAttribute('open');
    for (let child = node.lastChild; child; child = child.previousSibling) {
      if (closed && child.nodeName !== 'SUMMARY') continue;
      pending.push(child);
    }
  }
  return chunks.join('').replace(/\s+/gu, ' ').trim();
}
