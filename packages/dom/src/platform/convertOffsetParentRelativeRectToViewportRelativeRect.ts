import type {Elements, Rect, Strategy} from '@floating-ui/core';
import {createCoords} from '@floating-ui/utils';
import {
  getDocumentElement,
  getNodeName,
  getNodeScroll,
  isElement,
  isHTMLElement,
  isOverflowElement,
} from '@floating-ui/utils/dom';

import {getBoundingClientRect} from '../utils/getBoundingClientRect';
import {
  getCurrentCSSZoom,
  getRelativeCSSZoom,
} from '../utils/getCurrentCSSZoom';
import {getScale} from './getScale';
import {getHTMLOffset} from '../utils/getHTMLOffset';

export function convertOffsetParentRelativeRectToViewportRelativeRect({
  elements,
  rect,
  offsetParent,
  strategy,
}: {
  elements?: Elements | undefined;
  rect: Rect;
  offsetParent: Element | Window;
  strategy: Strategy;
}): Rect {
  const isFixed = strategy === 'fixed';
  const documentElement = getDocumentElement(offsetParent);

  if (offsetParent === documentElement) {
    return rect;
  }

  let scroll = {scrollLeft: 0, scrollTop: 0};
  let scale = createCoords(1);
  let offsetX = 0;
  let offsetY = 0;
  const isOffsetParentAnHTMLElement = isHTMLElement(offsetParent);

  if (isOffsetParentAnHTMLElement || !isFixed) {
    if (
      getNodeName(offsetParent) !== 'body' ||
      isOverflowElement(documentElement)
    ) {
      scroll = getNodeScroll(offsetParent);
    }

    if (isOffsetParentAnHTMLElement) {
      const offsetRect = getBoundingClientRect(offsetParent);
      scale = getScale(offsetParent);
      offsetX = offsetRect.x + offsetParent.clientLeft * scale.x;
      offsetY = offsetRect.y + offsetParent.clientTop * scale.y;
    }
  }

  const htmlOffset =
    !isOffsetParentAnHTMLElement && !isFixed
      ? getHTMLOffset(documentElement, scroll)
      : createCoords(0);

  if (!isElement(offsetParent) && elements) {
    scale = createCoords(getCurrentCSSZoom(elements.floating));
  }

  // `getRectRelativeToOffsetParent()` divides the rect by the floating
  // element's CSS zoom relative to an HTML element offset parent when the
  // strategy is `absolute`, so the coordinates are in the floating element's
  // zoom space. Undo that here. Scroll and border offsets are read in the
  // offset parent's space and must not be scaled by this ratio.
  const relativeZoom =
    elements &&
    isOffsetParentAnHTMLElement &&
    strategy === 'absolute' &&
    isHTMLElement(elements.floating)
      ? getRelativeCSSZoom(elements.floating, offsetParent)
      : 1;
  const scaleX = scale.x * relativeZoom;
  const scaleY = scale.y * relativeZoom;

  return {
    width: rect.width * scaleX,
    height: rect.height * scaleY,
    x:
      rect.x * scaleX -
      scroll.scrollLeft * (isOffsetParentAnHTMLElement ? scale.x : 1) +
      offsetX +
      htmlOffset.x,
    y:
      rect.y * scaleY -
      scroll.scrollTop * (isOffsetParentAnHTMLElement ? scale.y : 1) +
      offsetY +
      htmlOffset.y,
  };
}
