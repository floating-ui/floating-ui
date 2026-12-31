import type {Coords} from '@floating-ui/core';
import {createCoords} from '@floating-ui/utils';
import {getComputedStyle, isContainingBlock} from '@floating-ui/utils/dom';

import {getCurrentCSSZoom} from './getCurrentCSSZoom';
import {isStaticPositioned} from './isStaticPositioned';

// The floating element isn't positioned from a static <html>, so the margins of
// the <html> must not affect its position. They are 0 if it is positioned from
// the <html>.
export function getStaticHTMLMargin(html: Element): Coords {
  if (!isStaticPositioned(html) || isContainingBlock(html)) {
    return createCoords(0);
  }

  const css = getComputedStyle(html);
  const zoom = getCurrentCSSZoom(html);
  return {
    x: (parseFloat(css.marginLeft) || 0) * zoom,
    y: (parseFloat(css.marginTop) || 0) * zoom,
  };
}
