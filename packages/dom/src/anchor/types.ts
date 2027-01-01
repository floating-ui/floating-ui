import type {
  ClientRectObject,
  Dimensions,
  Padding,
  Rect,
  Side as PhysicalSide,
  Strategy,
} from '@floating-ui/utils';

import type {ReferenceElement} from '../types';

export type {ClientRectObject, Dimensions, Padding, PhysicalSide, Rect};
export type {ReferenceElement, VirtualElement} from '../types';

export type Side = PhysicalSide | 'inline-start' | 'inline-end';
export type Align = 'start' | 'center' | 'end';
export type Boundary = 'clipping-ancestors' | Element | Element[] | Rect;

export type OffsetFunction = (data: {
  side: PhysicalSide;
  align: Align;
  anchor: Dimensions;
  floating: Dimensions;
}) => number;

export interface CollisionAvoidance {
  /**
   * What to do when the requested side doesn't fit.
   * - `'flip'`: use the opposite side.
   * - `'shift'`: keep the side and move into view, over the anchor if needed.
   * - `'none'`: keep the side.
   * @default 'flip'
   */
  side?: 'flip' | 'shift' | 'none' | undefined;
  /**
   * What to do when the requested alignment doesn't fit.
   * - `'flip'`: swap `'start'` and `'end'`, then move into view. The same as
   *   `'shift'` when `side` is `'shift'`.
   * - `'shift'`: keep the alignment and move into view.
   * - `'none'`: keep the alignment.
   * @default 'flip'
   */
  align?: 'flip' | 'shift' | 'none' | undefined;
  /**
   * Which perpendicular side to try first when neither the requested side nor
   * its opposite fits. `'none'` tries neither. Only used when `side` is
   * `'flip'`.
   * @default 'none'
   */
  fallbackAxisSide?: 'start' | 'end' | 'none' | undefined;
}

export interface AnchorOptions {
  /**
   * The side of the anchor to place the floating element on.
   * @default 'bottom'
   */
  side?: Side | undefined;
  /**
   * How to align the floating element along that side.
   * @default 'center'
   */
  align?: Align | undefined;
  /**
   * Distance from the anchor in pixels.
   * @default 0
   */
  sideOffset?: number | OffsetFunction | undefined;
  /**
   * Distance along the alignment axis in pixels.
   * @default 0
   */
  alignOffset?: number | OffsetFunction | undefined;
  /**
   * The area the floating element is kept inside. The viewport always counts.
   * @default 'clipping-ancestors'
   */
  collisionBoundary?: Boundary | null | undefined;
  /**
   * Space to keep from the edges of the boundary.
   * @default 5
   */
  collisionPadding?: Padding | undefined;
  collisionAvoidance?: CollisionAvoidance | undefined;
  /**
   * Keep the side and alignment it flipped to for as long as they fit, rather
   * than going back once the requested ones do. Prevents a popup from jumping
   * when filtering resizes it.
   * @default false
   */
  lazyFlip?: boolean | undefined;
  /**
   * Keep the floating element in view after its anchor scrolls out of view. It
   * can cover the anchor when there isn't enough room.
   * @default false
   */
  sticky?: boolean | undefined;
  /**
   * Whether to follow the anchor as it scrolls, resizes or moves. When `false`,
   * only resizing the window updates the position.
   * @default true
   */
  trackAnchor?: boolean | undefined;
  /**
   * An element inside the floating element that points at the anchor.
   */
  arrow?: Element | null | undefined;
  /**
   * Space to keep between the arrow and the corners of the floating element.
   * @default 5
   */
  arrowPadding?: number | undefined;
  /**
   * The CSS `position` of the floating element.
   * @default 'absolute'
   */
  positionMethod?: Strategy | undefined;
  /**
   * The direction that logical sides resolve to.
   * @default the direction of the floating element
   */
  direction?: 'ltr' | 'rtl' | undefined;
  /**
   * Replaces the anchor's rect for a side, in client coordinates. Can be used
   * to position against one line of an inline element that wraps.
   */
  getAnchorRect?:
    | ((
        reference: ReferenceElement,
        side: PhysicalSide,
      ) => ClientRectObject | null | undefined)
    | undefined;
  /**
   * Places the floating element and its arrow, instead of the `translate`,
   * `inset`, `margin`, attributes and arrow styles that are set by default.
   * The `position` and the CSS variables are still set.
   */
  applyPosition?: ((position: PositionResult) => void) | undefined;
  /**
   * Called after each time the floating element is positioned, including before
   * `anchor()` returns.
   */
  onPosition?: ((position: PositionResult) => void) | undefined;
}

export interface PositionResult {
  /**
   * Position in the containing block, rounded to device pixels.
   */
  x: number;
  y: number;
  /**
   * The size of the floating element that the position was computed for.
   */
  width: number;
  height: number;
  /**
   * The side and alignment after avoiding collisions.
   */
  side: PhysicalSide;
  align: Align;
  /**
   * Whether the anchor is clipped or scrolled out of view.
   */
  anchorHidden: boolean;
  /**
   * The arrow's position inside the floating element. Only the coordinate on
   * the alignment axis is set.
   */
  arrowX: number | undefined;
  arrowY: number | undefined;
  /**
   * Whether the arrow can't point at the center of the anchor.
   */
  arrowUncentered: boolean;
}

export interface AnchorReturn {
  /**
   * Positions right away. Only needed when something moves that can't be
   * tracked, such as a virtual element.
   */
  update: () => void;
  /**
   * Replaces all of the options and positions right away. Tracking continues.
   */
  setOptions: (options: AnchorOptions) => void;
  /**
   * Stops tracking. The floating element keeps its position.
   */
  stop: () => void;
}
