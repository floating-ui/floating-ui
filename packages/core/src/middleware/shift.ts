import {
  type Axis,
  type Coords,
  clamp,
  evaluate,
  getSide,
  getSideAxis,
  min,
} from '@floating-ui/utils';

import {axisProps} from '../constants';
import type {DetectOverflowOptions} from '../detectOverflow';
import type {Derivable, Middleware, MiddlewareState} from '../types';

export interface ShiftOptions extends DetectOverflowOptions {
  /**
   * The axis that runs along the alignment of the floating element. Determines
   * whether overflow along this axis is checked to perform shifting.
   * @default true
   */
  mainAxis?: boolean | undefined;
  /**
   * The axis that runs along the side of the floating element. Determines
   * whether overflow along this axis is checked to perform shifting.
   * @default false
   */
  crossAxis?: boolean | undefined;
  /**
   * Accepts a function that limits the shifting done in order to prevent
   * detachment.
   */
  limiter?:
    | {
        fn: (state: MiddlewareState) => Coords;
        options?: any;
      }
    | undefined;
}

/**
 * Optimizes the visibility of the floating element by shifting it in order to
 * keep it in view when it will overflow the clipping boundary.
 * @see https://floating-ui.com/docs/shift
 */
export const shift = (
  options: ShiftOptions | Derivable<ShiftOptions> = {},
): Middleware => ({
  name: 'shift',
  options,
  async fn(state) {
    const {x, y, placement, platform} = state;

    const {
      mainAxis: checkMainAxis = true,
      crossAxis: checkCrossAxis = false,
      limiter,
      ...detectOverflowOptions
    } = evaluate(options, state);

    const overflow = await platform.detectOverflow(
      state,
      detectOverflowOptions,
    );
    const sideAxis = getSideAxis(placement);
    const coords = {x, y};
    const enabled = {} as {[key in Axis]: boolean};

    for (const axis of ['x', 'y'] as const) {
      const [, minSide, maxSide] = axisProps[axis];
      const coord = coords[axis];

      enabled[axis] = axis === sideAxis ? checkCrossAxis : checkMainAxis;

      if (enabled[axis]) {
        coords[axis] = clamp(
          coord + overflow[minSide],
          coord,
          coord - overflow[maxSide],
        );
      }
    }

    const limitedCoords = limiter ? limiter.fn({...state, ...coords}) : coords;

    return {
      ...limitedCoords,
      data: {
        x: limitedCoords.x - x,
        y: limitedCoords.y - y,
        enabled,
      },
    };
  },
});

type LimitShiftOffset =
  | number
  | {
      /**
       * Offset the limiting of the axis that runs along the alignment of the
       * floating element.
       */
      mainAxis?: number | undefined;
      /**
       * Offset the limiting of the axis that runs along the side of the
       * floating element.
       */
      crossAxis?: number | undefined;
    };

export interface LimitShiftOptions {
  /**
   * Offset when limiting starts. `0` will limit when the opposite edges of the
   * reference and floating elements are aligned.
   * - positive = start limiting earlier
   * - negative = start limiting later
   */
  offset?: LimitShiftOffset | Derivable<LimitShiftOffset> | undefined;
  /**
   * Whether to limit the axis that runs along the alignment of the floating
   * element.
   */
  mainAxis?: boolean | undefined;
  /**
   * Whether to limit the axis that runs along the side of the floating element.
   */
  crossAxis?: boolean | undefined;
}

/**
 * Built-in `limiter` that will stop `shift()` at a certain point.
 */
export const limitShift = (
  options: LimitShiftOptions | Derivable<LimitShiftOptions> = {},
): {
  options: any;
  fn: (state: MiddlewareState) => Coords;
} => ({
  options,
  fn(state) {
    const {x, y, placement, rects, middlewareData} = state;

    const {
      offset = 0,
      mainAxis: checkMainAxis = true,
      crossAxis: checkCrossAxis = true,
    } = evaluate(options, state);

    const rawOffset = evaluate(offset, state);
    const {mainAxis: mainAxisOffset = 0, crossAxis: crossAxisOffset = 0} =
      typeof rawOffset === 'number' ? {mainAxis: rawOffset} : rawOffset;

    const sideAxis = getSideAxis(placement);
    const coords = {x, y};

    for (const axis of ['x', 'y'] as const) {
      const isSideAxis = axis === sideAxis;

      if (isSideAxis ? checkCrossAxis : checkMainAxis) {
        const [length, originSide] = axisProps[axis];
        const {reference, floating} = rects;
        // `offset()` moved the floating element away from the reference, so the
        // limit on that side moves along with it.
        const sideOffset = middlewareData.offset?.[axis] || 0;
        const [minOffset, maxOffset] = !isSideAxis
          ? [mainAxisOffset, -mainAxisOffset]
          : getSide(placement) === originSide
            ? [sideOffset, -crossAxisOffset]
            : [crossAxisOffset, sideOffset];
        const limitMin = reference[axis] - floating[length] + minOffset;
        const limitMax = reference[axis] + reference[length] + maxOffset;

        // Not `clamp()`: a large offset can invert the limits, and `clamp()` would
        // then always return the min limit.
        coords[axis] =
          coords[axis] < limitMin ? limitMin : min(coords[axis], limitMax);
      }
    }

    return coords;
  },
});
