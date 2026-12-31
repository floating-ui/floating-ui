type Prettify<T> = {
  [K in keyof T]: T[K];
} & {};

export type Alignment = 'start' | 'end';
export type Side = 'top' | 'right' | 'bottom' | 'left';
export type AlignedPlacement = `${Side}-${Alignment}`;
export type Placement = Prettify<Side | AlignedPlacement>;
export type Strategy = 'absolute' | 'fixed';
export type Axis = 'x' | 'y';
export type Coords = {[key in Axis]: number};
export type Length = 'width' | 'height';
export type Dimensions = {[key in Length]: number};
export type SideObject = {[key in Side]: number};
export type Rect = Prettify<Coords & Dimensions>;
export type Padding = number | Prettify<{[K in Side]?: number | undefined}>;
export type ClientRectObject = Prettify<Rect & SideObject>;

export interface ElementRects {
  reference: Rect;
  floating: Rect;
}

/**
 * Custom positioning reference element.
 * @see https://floating-ui.com/docs/virtual-elements
 */
export interface VirtualElement {
  getBoundingClientRect(): ClientRectObject;
  getClientRects?: (() => Array<ClientRectObject>) | undefined;
  contextElement?: any;
}

export const sides: Side[] = ['top', 'right', 'bottom', 'left'];
export const alignments: Alignment[] = ['start', 'end'];
export const placements: Placement[] = sides.reduce(
  (acc: Placement[], side) => acc.concat(side, `${side}-start`, `${side}-end`),
  [],
);

export const min = Math.min;
export const max = Math.max;
export const round = Math.round;
export const floor = Math.floor;
export const createCoords = (v: number) => ({x: v, y: v});

const oppositeSideMap = {
  left: 'right',
  right: 'left',
  bottom: 'top',
  top: 'bottom',
};

export function clamp(start: number, value: number, end: number): number {
  return max(start, min(value, end));
}

export function evaluate<T, P>(value: T | ((param: P) => T), param: P): T {
  return typeof value === 'function'
    ? (value as (param: P) => T)(param)
    : value;
}

export function getSide(placement: Placement): Side {
  return placement.split('-')[0] as Side;
}

export function getAlignment(placement: Placement): Alignment | undefined {
  return placement.split('-')[1] as Alignment | undefined;
}

export function getOppositeAxis(axis: Axis): Axis {
  return axis === 'x' ? 'y' : 'x';
}

export function getAxisLength(axis: Axis): Length {
  return axis === 'y' ? 'height' : 'width';
}

export function getSideAxis(placement: Placement): Axis {
  const firstChar = placement[0];
  return firstChar === 't' || firstChar === 'b' ? 'y' : 'x';
}

export function getAlignmentAxis(placement: Placement): Axis {
  return getOppositeAxis(getSideAxis(placement));
}

export function getAlignmentSides(
  placement: Placement,
  rects: ElementRects,
  rtl = false,
): [Side, Side] {
  const length = getSideAxis(placement) === 'y' ? 'width' : 'height';

  // The floating element extends past the reference on the side opposite to the
  // aligned edge, unless the reference is the larger of the two.
  return getSideList(
    placement,
    (getAlignment(placement) === getStartAlignment(placement, rtl)) ===
      rects.reference[length] > rects.floating[length],
  );
}

export function getExpandedPlacements(placement: Placement): Array<Placement> {
  const oppositePlacement = getOppositePlacement(placement);

  return [
    getOppositeAlignmentPlacement(placement),
    oppositePlacement,
    getOppositeAlignmentPlacement(oppositePlacement),
  ];
}

export function getOppositeAlignmentPlacement<T extends string>(
  placement: T,
): T {
  return placement.replace(/start|end/, (a) =>
    a === 'end' ? 'start' : 'end',
  ) as T;
}

// The alignment whose edge is at the left or top.
function getStartAlignment(placement: Placement, rtl?: boolean): Alignment {
  return rtl && getSideAxis(placement) === 'y' ? 'end' : 'start';
}

// The sides that run along the alignment axis of the placement.
function getSideList(placement: Placement, isStart: boolean): [Side, Side] {
  const isYAxis = getSideAxis(placement) === 'y';
  const start = isYAxis ? 'left' : 'top';
  const end = isYAxis ? 'right' : 'bottom';
  return isStart ? [start, end] : [end, start];
}

export function getOppositeAxisPlacements(
  placement: Placement,
  flipAlignment: boolean,
  direction: 'none' | Alignment,
  rtl?: boolean,
): Placement[] {
  const alignment = getAlignment(placement);
  let list: Placement[] = getSideList(
    placement,
    // `none` is the same as `end`.
    (direction === 'start') === (getStartAlignment(placement, rtl) === 'start'),
  );

  if (alignment) {
    list = list.map((side) => `${side}-${alignment}` as Placement);

    if (flipAlignment) {
      list = list.concat(list.map(getOppositeAlignmentPlacement));
    }
  }

  return list;
}

export function getOppositePlacement<T extends string>(placement: T): T {
  const side = getSide(placement as Placement);
  return placement.replace(side, oppositeSideMap[side]) as T;
}

export function expandPaddingObject(
  padding: Exclude<Padding, number>,
): SideObject {
  return getPaddingObject(padding);
}

export function getPaddingObject(padding: Padding): SideObject {
  const result = {} as SideObject;
  for (const side of sides) {
    result[side] = typeof padding === 'number' ? padding : padding[side] ?? 0;
  }
  return result;
}

export function rectToClientRect(rect: Rect): ClientRectObject {
  const {x, y, width, height} = rect;
  return {
    width,
    height,
    top: y,
    left: x,
    right: x + width,
    bottom: y + height,
    x,
    y,
  };
}
