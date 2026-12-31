import {
  type Axis,
  evaluate,
  getAlignment,
  getSide,
  getSideAxis,
  max,
  min,
} from '@floating-ui/utils';

import {axisProps} from '../constants';
import type {DetectOverflowOptions} from '../detectOverflow';
import type {Derivable, Middleware, MiddlewareState} from '../types';

// Method syntax keeps callback parameters bivariant, but expressing the
// explicit `| undefined` required by `exactOptionalPropertyTypes` needs
// property syntax, which is contravariant under `strictFunctionTypes`.
// Extracting the function from a method position restores that bivariance so
// consumers can still assign callbacks with narrower parameter types.
type BivariantCallback<T extends (...args: any[]) => any> = {
  bivariance(...args: Parameters<T>): ReturnType<T>;
}['bivariance'];

export interface SizeOptions extends DetectOverflowOptions {
  /**
   * Function that is called to perform style mutations to the floating element
   * to change its size.
   * @default undefined
   */
  apply?:
    | BivariantCallback<
        (
          args: MiddlewareState & {
            availableWidth: number;
            availableHeight: number;
          },
        ) => void | Promise<void>
      >
    | undefined;
}

/**
 * Provides data that allows you to change the size of the floating element —
 * for instance, prevent it from overflowing the clipping boundary or match the
 * width of the reference element.
 * @see https://floating-ui.com/docs/size
 */
export const size = (
  options: SizeOptions | Derivable<SizeOptions> = {},
): Middleware => ({
  name: 'size',
  options,
  async fn(state) {
    const {placement, rects, platform, elements} = state;

    const {apply, ...detectOverflowOptions} = evaluate(options, state);

    const overflow = await platform.detectOverflow(
      state,
      detectOverflowOptions,
    );
    const {floating} = rects;
    const alignment = getAlignment(placement);
    const sideAxis = getSideAxis(placement);
    const shiftData = state.middlewareData.shift;
    const endAlignment =
      sideAxis === 'y' && (await platform.isRTL?.(elements.floating))
        ? 'start'
        : 'end';

    const getAvailableLength = (axis: Axis) => {
      const [length, minSide, maxSide] = axisProps[axis];
      const minOverflow = overflow[minSide];
      const maxOverflow = overflow[maxSide];
      const clippingLength = floating[length] - minOverflow - maxOverflow;

      if (shiftData?.enabled[axis]) {
        return clippingLength;
      }

      if (axis !== sideAxis && !shiftData && !alignment) {
        return floating[length] - 2 * max(minOverflow, maxOverflow);
      }

      // The floating element is anchored on one side and grows toward the
      // other.
      const growsTowardMin =
        axis === sideAxis
          ? getSide(placement) === minSide
          : alignment === endAlignment;

      return min(
        floating[length] - (growsTowardMin ? minOverflow : maxOverflow),
        clippingLength,
      );
    };

    // Read first, since a custom platform may return a live object that `apply`
    // changes.
    const {width, height} = floating;

    await apply?.({
      ...state,
      availableWidth: getAvailableLength('x'),
      availableHeight: getAvailableLength('y'),
    });

    const next = await platform.getDimensions(elements.floating);

    return {
      reset: (next.width !== width || next.height !== height) && {
        rects: true,
      },
    };
  },
});
