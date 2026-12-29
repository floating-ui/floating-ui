import {getComputedStyle, isContainingBlock} from '@floating-ui/utils/dom';

import {getCurrentCSSZoom} from './getCurrentCSSZoom';
import {isStaticPositioned} from './isStaticPositioned';

// The floating element isn't positioned from a static <html>, so the margins of
// the <html> must not affect its position.
export function isStaticHTML(html: Element): boolean {
  return isStaticPositioned(html) && !isContainingBlock(html);
}

// If <html> has a CSS width greater than the viewport, then this will be
// incorrect for RTL.
export function getWindowScrollBarX(
  html: Element,
  rect: DOMRect = html.getBoundingClientRect(),
): number {
  const marginLeft = isStaticHTML(html)
    ? parseFloat(getComputedStyle(html).marginLeft) || 0
    : 0;
  return rect.left + html.scrollLeft - marginLeft * getCurrentCSSZoom(html);
}
