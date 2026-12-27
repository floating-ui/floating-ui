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
import {getCurrentCSSZoom} from '../utils/getCurrentCSSZoom';
import {getScale} from './getScale';
import {getHTMLOffset} from '../utils/getHTMLOffset';
import {getBothEdgesGutter} from '../utils/getWindowScrollBarX';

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

  const htmlOffset = !isOffsetParentAnHTMLElement
    ? getHTMLOffset(documentElement, scroll, isFixed)
    : createCoords(0);

  // An element offset parent already includes the start gutter in offsetX.
  // Window-relative coordinates need it added back for viewport clipping.
  if (htmlOffset.x > 0) {
    offsetX = getBothEdgesGutter(documentElement, htmlOffset.x);
  }

  if (!isElement(offsetParent) && elements) {
    scale = createCoords(getCurrentCSSZoom(elements.floating));
  }

  return {
    width: rect.width * scale.x,
    height: rect.height * scale.y,
    x:
      rect.x * scale.x -
      scroll.scrollLeft * (isOffsetParentAnHTMLElement ? scale.x : 1) +
      offsetX,
    y:
      rect.y * scale.y -
      scroll.scrollTop * (isOffsetParentAnHTMLElement ? scale.y : 1) +
      offsetY +
      htmlOffset.y,
  };
}
