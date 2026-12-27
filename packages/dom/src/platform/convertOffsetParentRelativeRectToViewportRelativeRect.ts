import type {Elements, Rect, Strategy} from '@floating-ui/core';
import {getDocumentElement} from '@floating-ui/utils/dom';

import {getOffsetSpace} from '../utils/getOffsetSpace';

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
  if (offsetParent === getDocumentElement(offsetParent)) {
    return rect;
  }

  const {x, y, scale} = getOffsetSpace(
    offsetParent,
    strategy,
    elements?.floating,
  );

  return {
    width: rect.width * scale.x,
    height: rect.height * scale.y,
    x: rect.x * scale.x + x,
    y: rect.y * scale.y + y,
  };
}
