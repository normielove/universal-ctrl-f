import { liveRange, type Occurrence } from './matches';

// Measure the actual text, even when the whole article is a single paragraph.
// Move inner scrollports first. Each move changes viewport-relative geometry.
export function centerMatch(match: Occurrence) {
  const part = match.ranges[0];
  if (
    !part?.startContainer.isConnected ||
    part.endOffset > (part.endContainer.nodeValue?.length ?? 0)
  )
    return;
  const range = liveRange(part);
  if (!range.getClientRects) return;
  function center(
    view: Window | Element,
    top: number,
    height: number,
    left: number,
    width: number,
  ) {
    const rect = range.getClientRects()[0];
    if (!rect) return;
    const y = rect.top + rect.height / 2 - top - height / 2;
    const x =
      rect.left < left || rect.right > left + width
        ? rect.left + rect.width / 2 - left - width / 2
        : 0;
    if (Math.abs(y) > 1 || Math.abs(x) > 1) view.scrollBy({ top: y, left: x, behavior: 'instant' });
  }
  for (
    let node = part.startContainer.parentElement;
    node && node !== document.scrollingElement;
    node = node.parentElement
  ) {
    if (node.scrollHeight <= node.clientHeight && node.scrollWidth <= node.clientWidth) continue;
    const style = getComputedStyle(node);
    if (!/auto|scroll|hidden/.test(style.overflowY + ' ' + style.overflowX)) continue;
    const bounds = node.getBoundingClientRect();
    center(
      node,
      bounds.top + node.clientTop,
      node.clientHeight,
      bounds.left + node.clientLeft,
      node.clientWidth,
    );
  }
  center(window, 0, window.innerHeight, 0, window.innerWidth);
}
