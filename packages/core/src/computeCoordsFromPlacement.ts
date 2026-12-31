import type {Coords, ElementRects, Placement} from '@floating-ui/utils';
import {
  getAlignment,
  getOppositeAxis,
  getSide,
  getSideAxis,
} from '@floating-ui/utils';

import {axisProps} from './constants';

export function computeCoordsFromPlacement(
  {reference, floating}: ElementRects,
  placement: Placement,
  rtl?: boolean,
): Coords {
  const sideAxis = getSideAxis(placement);
  const alignmentAxis = getOppositeAxis(sideAxis);
  const [sideLength, originSide] = axisProps[sideAxis];
  const [alignLength] = axisProps[alignmentAxis];
  const alignment = getAlignment(placement);
  const commonAlign = reference[alignLength] / 2 - floating[alignLength] / 2;

  return {
    [sideAxis]:
      reference[sideAxis] +
      (getSide(placement) === originSide
        ? -floating[sideLength]
        : reference[sideLength]),
    [alignmentAxis]:
      reference[alignmentAxis] +
      reference[alignLength] / 2 -
      floating[alignLength] / 2 +
      (alignment
        ? commonAlign *
          (alignment === (rtl && sideAxis === 'y' ? 'start' : 'end') ? 1 : -1)
        : 0),
  } as Coords;
}
