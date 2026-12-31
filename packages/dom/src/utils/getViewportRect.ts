import type {Rect, RootBoundary, Strategy} from '@floating-ui/core';
import {
  getComputedStyle,
  getDocumentElement,
  getWindow,
  isWebKit,
} from '@floating-ui/utils/dom';

import {getCurrentCSSZoom} from './getCurrentCSSZoom';

// Safety check: ensure the scrollbar space is reasonable in case this
// calculation is affected by unusual styles.
// Most scrollbars leave 15-18px of space.
const SCROLLBAR_MAX = 25;

type ViewportRootBoundary = Extract<
  RootBoundary,
  'viewport' | 'layoutViewport'
>;

export function getViewportRect(
  element: Element,
  strategy: Strategy,
  rootBoundary: ViewportRootBoundary = 'viewport',
): Rect {
  const html = getDocumentElement(element);
  const visualViewport = getWindow(element).visualViewport;

  let width = html.clientWidth;
  let height = html.clientHeight;
  let x = 0;
  let y = 0;

  if (visualViewport) {
    const isVisual = rootBoundary === 'viewport';
    // Client coordinates are relative to the layout viewport, except in
    // WebKit with an `absolute` strategy, where they are relative to the
    // visual viewport.
    const factor = +isVisual - +(isWebKit() && strategy !== 'fixed');

    x = visualViewport.offsetLeft * factor;
    y = visualViewport.offsetTop * factor;

    if (isVisual) {
      width = visualViewport.width;
      height = visualViewport.height;
    }
  }

  // `scrollbar-gutter: stable` on the <html> reserves gutter space that shrinks
  // the visual width. In standards mode, only the border box reflects it. In
  // quirks mode, `html.clientWidth` also shrinks, so compare it with the chosen
  // viewport width instead. The layout width is used rather than the border box
  // width so a root transform is not mistaken for one.
  const reservedWidth =
    html.ownerDocument.compatMode === 'BackCompat'
      ? width - html.clientWidth
      : html.clientWidth - html.offsetWidth * getCurrentCSSZoom(html);

  if (
    reservedWidth > 0 &&
    reservedWidth / getCurrentCSSZoom(html.ownerDocument.body || html) <=
      SCROLLBAR_MAX &&
    // A left-side scrollbar is already handled by `getOffsetSpace` and
    // `visualViewport.width`. `both-edges` also shifts the <html> origin by the
    // inline-start gutter, so it fails this check and stays uncorrected.
    html.getBoundingClientRect().left + html.scrollLeft <= 0 &&
    // Only a declared gutter (`stable [both-edges]`) reserves space; any other
    // narrowing of the <html> box (a margin, a width) must not be treated as
    // one.
    /^s/.test(getComputedStyle(html).scrollbarGutter)
  ) {
    width -= reservedWidth;
  }

  return {width, height, x, y};
}
