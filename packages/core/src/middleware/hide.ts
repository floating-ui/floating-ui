import type {SideObject} from '@floating-ui/utils';
import {evaluate, getSideAxis, sides} from '@floating-ui/utils';

import {axisProps} from '../constants';
import type {DetectOverflowOptions} from '../detectOverflow';
import type {Derivable, Middleware} from '../types';

export interface HideOptions extends DetectOverflowOptions {
  /**
   * The strategy used to determine when to hide the floating element.
   */
  strategy?: 'referenceHidden' | 'escaped' | undefined;
}

/**
 * Provides data to hide the floating element in applicable situations, such as
 * when it is not in the same clipping context as the reference element.
 * @see https://floating-ui.com/docs/hide
 */
export const hide = (
  options: HideOptions | Derivable<HideOptions> = {},
): Middleware => ({
  name: 'hide',
  options,
  async fn(state) {
    const {rects, platform} = state;

    const {strategy = 'referenceHidden', ...detectOverflowOptions} = evaluate(
      options,
      state,
    );

    const escaped = strategy === 'escaped';
    const overflow = await platform.detectOverflow(state, {
      ...detectOverflowOptions,
      ...(escaped ? {altBoundary: true} : {elementContext: 'reference'}),
    });
    const rect = escaped ? rects.floating : rects.reference;
    const offsets = {} as SideObject;

    sides.forEach((side) => {
      offsets[side] = overflow[side] - rect[axisProps[getSideAxis(side)][0]];
    });

    return {
      data: {
        [`${strategy}Offsets`]: offsets,
        [strategy]: sides.some((side) => offsets[side] >= 0),
      },
    };
  },
});
