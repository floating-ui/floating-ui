import type {Rect, RootBoundary, Strategy} from '@floating-ui/core';
import {min} from '@floating-ui/utils';
import {getComputedStyle, getWindow, isWebKit} from '@floating-ui/utils/dom';

import {getDocumentElement} from '../platform/getDocumentElement';
import {getCurrentCSSZoom} from './getCurrentCSSZoom';
import {
  getBothEdgesGutter,
  getWindowScrollBarX,
  SCROLLBAR_MAX,
} from './getWindowScrollBarX';

type ViewportRootBoundary = Extract<
  RootBoundary,
  'viewport' | 'layoutViewport'
>;

export function getViewportRect(
  element: Element,
  strategy: Strategy,
  rootBoundary: ViewportRootBoundary = 'viewport',
): Rect {
  const isLayoutViewport = rootBoundary === 'layoutViewport';
  const win = getWindow(element);
  const html = getDocumentElement(element);
  const visualViewport = win.visualViewport;

  let width = html.clientWidth;
  let height = html.clientHeight;
  let x = 0;
  let y = 0;

  if (visualViewport) {
    // Client coordinates are relative to the layout viewport, except in
    // WebKit with an `absolute` strategy, where they are relative to the
    // visual viewport.
    const layoutRelativeClientCoords = !isWebKit() || strategy === 'fixed';

    if (isLayoutViewport) {
      if (!layoutRelativeClientCoords) {
        x = -visualViewport.offsetLeft;
        y = -visualViewport.offsetTop;
      }
    } else {
      width = visualViewport.width;
      height = visualViewport.height;

      if (layoutRelativeClientCoords) {
        x = visualViewport.offsetLeft;
        y = visualViewport.offsetTop;
      }
    }
  }

  // A left-side scrollbar is already excluded from the viewport. Only a
  // matching gutter on the other side needs an additional correction.
  const scrollbarX = getWindowScrollBarX(html);
  if (scrollbarX > 0) {
    const gutter = getBothEdgesGutter(html, scrollbarX);
    if (gutter) {
      // clientWidth already excludes an actual scrollbar. innerWidth
      // includes both gutters whether the scrollbar is present or not.
      x += gutter;
      width = min(width, win.innerWidth - 2 * gutter);
    }
  } else {
    // Use the untransformed layout width. In quirks mode clientWidth
    // already excludes the reserved gutter.
    const reservedWidth =
      win.document.compatMode === 'BackCompat'
        ? width - html.clientWidth
        : html.clientWidth - html.offsetWidth * getCurrentCSSZoom(html);
    if (
      reservedWidth > 0 &&
      reservedWidth <=
        SCROLLBAR_MAX * getCurrentCSSZoom(html.ownerDocument.body || html) &&
      getComputedStyle(html).scrollbarGutter === 'stable'
    ) {
      width -= reservedWidth;
    }
  }

  return {
    width,
    height,
    x,
    y,
  };
}
