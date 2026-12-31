import type {Rect, Strategy} from '@floating-ui/core';
import {
  getComputedStyle,
  getFrameElement,
  getWindow,
  isElement,
} from '@floating-ui/utils/dom';

import type {VirtualElement} from '../types';
import {getOffsetSpace} from './getOffsetSpace';
import {getPaddingBox} from './getPaddingBox';
import {getVisualOffsets} from './getVisualOffsets';
import {unwrapElement} from './unwrapElement';

export function getRectRelativeToOffsetParent(
  element: Element | VirtualElement,
  offsetParent: Element | Window,
  strategy: Strategy,
  floating: Element,
): Rect {
  const domElement = unwrapElement(element);
  const space = getOffsetSpace(offsetParent, strategy, floating);
  let {left: x, top: y, width, height} = element.getBoundingClientRect();
  let win = getWindow(domElement);

  if (strategy === 'fixed' && offsetParent === win) {
    const visualOffsets = getVisualOffsets(win);
    x += visualOffsets.x;
    y += visualOffsets.y;
  }

  // Stop in the offset parent's window. A named form control can shadow
  // ownerDocument on the floating element.
  const offsetWindow = isElement(offsetParent)
    ? getWindow(offsetParent)
    : offsetParent;
  let iframe: Element | null;
  while (
    domElement &&
    win !== offsetWindow &&
    (iframe = getFrameElement(win))
  ) {
    const box = getPaddingBox(iframe);
    const css = getComputedStyle(iframe);
    x = (x + parseFloat(css.paddingLeft)) * box.scale.x + box.x;
    y = (y + parseFloat(css.paddingTop)) * box.scale.y + box.y;
    width *= box.scale.x;
    height *= box.scale.y;
    win = getWindow(iframe);
  }

  return {
    x: (x - space.x - space.bar) / space.scale.x,
    y: (y - space.y) / space.scale.y,
    width: width / space.scale.x,
    height: height / space.scale.y,
  };
}
