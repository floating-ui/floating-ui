import type {Axis, Length, Side} from '@floating-ui/utils';

/**
 * The `[length, minSide, maxSide]` property names that belong to each axis, so
 * geometry can be written once and applied to either axis.
 */
export const axisProps = {
  x: ['width', 'left', 'right'],
  y: ['height', 'top', 'bottom'],
} as const satisfies Record<Axis, readonly [Length, Side, Side]>;
