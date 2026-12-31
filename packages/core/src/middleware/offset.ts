import {evaluate, getAlignment, getSide, getSideAxis} from '@floating-ui/utils';

import {axisProps} from '../constants';
import type {Derivable, Middleware} from '../types';

type OffsetValue =
  | number
  | {
      /**
       * The axis that runs along the side of the floating element. Represents
       * the distance (gutter or margin) between the reference and floating
       * element.
       * @default 0
       */
      mainAxis?: number | undefined;
      /**
       * The axis that runs along the alignment of the floating element.
       * Represents the skidding between the reference and floating element.
       * @default 0
       */
      crossAxis?: number | undefined;
      /**
       * The same axis as `crossAxis` but applies only to aligned placements
       * and inverts the `end` alignment. When set to a number, it overrides the
       * `crossAxis` value.
       *
       * A positive number will move the floating element in the direction of
       * the opposite edge to the one that is aligned, while a negative number
       * the reverse.
       * @default null
       */
      alignmentAxis?: number | null | undefined;
    };

// For type backwards-compatibility, the `OffsetOptions` type was also
// Derivable.
export type OffsetOptions = OffsetValue | Derivable<OffsetValue>;

/**
 * Modifies the placement by translating the floating element along the
 * specified axes.
 * A number (shorthand for `mainAxis` or distance), or an axes configuration
 * object may be passed.
 * @see https://floating-ui.com/docs/offset
 */
export const offset = (options: OffsetOptions = 0): Middleware => ({
  name: 'offset',
  options,
  async fn(state) {
    const {x, y, placement, middlewareData, platform, elements} = state;
    const rtl = await platform.isRTL?.(elements.floating);
    const rawValue = evaluate(options, state);
    const {mainAxis, crossAxis, alignmentAxis} =
      typeof rawValue === 'number'
        ? ({mainAxis: rawValue} as Exclude<OffsetValue, number>)
        : rawValue;

    // If the placement is the same and the arrow caused an alignment offset
    // then we don't need to change the positioning coordinates.
    if (
      placement === middlewareData.offset?.placement &&
      middlewareData.arrow?.alignmentOffset
    ) {
      return {};
    }

    const alignment = getAlignment(placement);
    const sideAxis = getSideAxis(placement);
    const isVertical = sideAxis === 'y';

    const mainAxisOffset =
      (mainAxis || 0) *
      (getSide(placement) === axisProps[sideAxis][1] ? -1 : 1);
    const crossAxisOffset =
      (alignment && typeof alignmentAxis === 'number'
        ? alignmentAxis * (alignment === 'end' ? -1 : 1)
        : crossAxis || 0) * (rtl && isVertical ? -1 : 1);

    const diffX = isVertical ? crossAxisOffset : mainAxisOffset;
    const diffY = isVertical ? mainAxisOffset : crossAxisOffset;

    return {
      x: x + diffX,
      y: y + diffY,
      data: {x: diffX, y: diffY, placement},
    };
  },
});
