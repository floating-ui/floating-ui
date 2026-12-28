import {min} from '@floating-ui/utils';
import {getComputedStyle, getWindow} from '@floating-ui/utils/dom';

import {getCurrentCSSZoom} from './getCurrentCSSZoom';

// Most classic scrollbars take 15–18 CSS pixels per edge.
export const SCROLLBAR_MAX = 25;

// If <html> has a CSS width greater than the viewport, then this will be
// incorrect for RTL.
export function getWindowScrollBarX(
  html: Element,
  rect: DOMRect = html.getBoundingClientRect(),
): number {
  // In quirks mode the body can scroll instead of the document element.
  return (
    rect.left +
    (html.ownerDocument.compatMode === 'BackCompat'
      ? getWindow(html).scrollX
      : html.scrollLeft)
  );
}

// A stable both-edges gutter shifts the window's origin. Don't mistake a
// margin or a transform on the root for a gutter on overlay scrollbars.
export function getBothEdgesGutter(html: HTMLElement, left: number) {
  const css = getComputedStyle(html);
  if (css.scrollbarGutter === 'stable both-edges') {
    const zoom = getCurrentCSSZoom(html);
    const inset = left - (parseFloat(css.marginLeft) || 0) * zoom;
    // A transform can shrink the root's bounding rect without changing
    // its layout width. An explicitly oversized root gives no such bound.
    const reservedWidth = getWindow(html).innerWidth - html.offsetWidth * zoom;
    const gutter = reservedWidth < 0 ? inset : min(inset, reservedWidth / 2);
    if (
      gutter > 0 &&
      gutter <=
        SCROLLBAR_MAX * getCurrentCSSZoom(html.ownerDocument.body || html)
    ) {
      return gutter;
    }
  }
  return 0;
}
