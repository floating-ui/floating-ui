import type {Coords} from '@floating-ui/core';
import {createCoords} from '@floating-ui/utils';
import {isWebKit} from '@floating-ui/utils/dom';

// In WebKit, client coordinates are relative to the visual viewport.
export function getVisualOffsets(win: Window): Coords {
  const visualViewport = win.visualViewport;
  return isWebKit() && visualViewport
    ? {x: visualViewport.offsetLeft, y: visualViewport.offsetTop}
    : createCoords(0);
}
