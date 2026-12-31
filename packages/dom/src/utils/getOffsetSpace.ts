import type {Strategy} from '@floating-ui/core';
import {createCoords} from '@floating-ui/utils';
import {
  getDocumentElement,
  getNodeName,
  isElement,
  isHTMLElement,
  isOverflowElement,
} from '@floating-ui/utils/dom';

import {getCurrentCSSZoom} from './getCurrentCSSZoom';
import {getPaddingBox} from './getPaddingBox';
import {getStaticHTMLMargin} from './getStaticHTMLMargin';

// The coordinate space `left`/`top` resolve in: `viewport = local * scale + xy`.
// `bar` is the width of a left-side <html> scrollbar, which only the inverse
// conversion compensates for.
export function getOffsetSpace(
  offsetParent: Element | Window,
  strategy: Strategy,
  floating?: Element,
) {
  const html = getDocumentElement(offsetParent);

  if (isHTMLElement(offsetParent)) {
    const box = getPaddingBox(offsetParent);
    // In quirks mode, the <body> reports the scroll of the viewport.
    if (getNodeName(offsetParent) !== 'body' || isOverflowElement(html)) {
      box.x -= offsetParent.scrollLeft * box.scale.x;
      box.y -= offsetParent.scrollTop * box.scale.y;
    }
    return box;
  }

  const isFixed = strategy === 'fixed';
  const rect = html.getBoundingClientRect();
  const margin = getStaticHTMLMargin(html);

  return {
    x: isFixed ? 0 : -html.scrollLeft,
    y: isFixed ? 0 : rect.top - margin.y,
    // The coords resolve in the floating element's own CSS-zoom space.
    scale: createCoords(
      isElement(offsetParent) ? 1 : getCurrentCSSZoom(floating),
    ),
    bar: rect.left + html.scrollLeft - margin.x,
  };
}
