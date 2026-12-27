import type {Padding, SideObject} from '@floating-ui/utils';
import {evaluate, getPaddingObject, rectToClientRect} from '@floating-ui/utils';

import {axisProps} from './constants';
import type {
  Boundary,
  Derivable,
  ElementContext,
  MiddlewareState,
  RootBoundary,
} from './types';

export interface DetectOverflowOptions {
  /**
   * The clipping element(s) or area in which overflow will be checked.
   * @default 'clippingAncestors'
   */
  boundary?: Boundary | undefined;
  /**
   * The root clipping area in which overflow will be checked.
   * @default 'viewport'
   */
  rootBoundary?: RootBoundary | undefined;
  /**
   * The element in which overflow is being checked relative to a boundary.
   * @default 'floating'
   */
  elementContext?: ElementContext | undefined;
  /**
   * Whether to check for overflow using the alternate element's boundary
   * (`clippingAncestors` boundary only).
   * @default false
   */
  altBoundary?: boolean | undefined;
  /**
   * Virtual padding for the resolved overflow detection offsets.
   * @default 0
   */
  padding?: Padding | undefined;
}

/**
 * Resolves with an object of overflow side offsets that determine how much the
 * element is overflowing a given clipping boundary on each side.
 * - positive = overflowing the boundary by that number of pixels
 * - negative = how many pixels left before it will overflow
 * - 0 = lies flush with the boundary
 * @see https://floating-ui.com/docs/detectOverflow
 */
export async function detectOverflow(
  state: MiddlewareState,
  options: DetectOverflowOptions | Derivable<DetectOverflowOptions> = {},
): Promise<SideObject> {
  const {x, y, platform, rects, elements, strategy} = state;

  const {
    boundary = 'clippingAncestors',
    rootBoundary = 'viewport',
    elementContext,
    altBoundary,
    padding = 0,
  } = evaluate(options, state);

  // Snapshot the padding before async measurements, since concurrent calls
  // can share a mutable padding object. Reuse the copy for the result.
  const overflow = getPaddingObject(padding);
  const isFloatingContext = elementContext !== 'reference';
  const element =
    elements[isFloatingContext === !altBoundary ? 'floating' : 'reference'];

  // Copy it, since a custom platform can reuse the object for the next rect.
  const clippingRect = rectToClientRect(
    await platform.getClippingRect({
      element:
        (await platform.isElement?.(element)) ?? true
          ? element
          : element.contextElement ||
            (await platform.getDocumentElement?.(elements.floating)),
      boundary,
      rootBoundary,
      strategy,
    }),
  );

  const rect = isFloatingContext
    ? {x, y, width: rects.floating.width, height: rects.floating.height}
    : rects.reference;
  const offsetParent = await platform.getOffsetParent?.(elements.floating);
  const elementRect = rectToClientRect(
    (await platform.convertOffsetParentRelativeRectToViewportRelativeRect?.({
      elements,
      rect,
      offsetParent,
      strategy,
    })) || rect,
  );

  // A zero-length axis carries no scale, so fall back to the other one: CSS
  // zoom is uniform, and that is the only scaling a Window offsetParent has.
  const scaleX = rect.width ? elementRect.width / rect.width : 0;
  const scaleY = rect.height ? elementRect.height / rect.height : 0;
  const offsetScale = ((await platform.isElement?.(offsetParent)) &&
    (await platform.getScale?.(offsetParent))) || {
    x: scaleX || scaleY || 1,
    y: scaleY || scaleX || 1,
  };

  for (const axis of ['y', 'x'] as const) {
    const [length, minSide, maxSide] = axisProps[axis];
    overflow[minSide] =
      (clippingRect[axis] - elementRect[axis] + overflow[minSide]) /
      offsetScale[axis];
    overflow[maxSide] =
      (elementRect[axis] +
        elementRect[length] -
        (clippingRect[axis] + clippingRect[length]) +
        overflow[maxSide]) /
      offsetScale[axis];
  }

  return overflow;
}
