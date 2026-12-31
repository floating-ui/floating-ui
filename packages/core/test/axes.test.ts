import type {Placement} from '@floating-ui/utils';
import {
  computePosition,
  flip,
  hide,
  limitShift,
  offset,
  shift,
  size,
} from '../src';
import type {Middleware, MiddlewareState} from '../src/types';

const position = (
  placement: Placement,
  middleware: Middleware[],
  {x = 100, y = 100, rtl = false} = {},
) =>
  computePosition(
    {},
    {},
    {
      placement,
      middleware,
      platform: {
        getElementRects: () => ({
          reference: {x, y, width: 40, height: 20},
          floating: {x: 0, y: 0, width: 80, height: 60},
        }),
        getDimensions: () => ({width: 80, height: 60}),
        getClippingRect: () => ({x: 0, y: 0, width: 300, height: 300}),
        isRTL: () => rtl,
      },
    },
  );

test.each([
  {placement: 'top', rtl: false, x: 85, y: 30},
  {placement: 'top', rtl: true, x: 75, y: 30},
  {placement: 'bottom', rtl: false, x: 85, y: 130},
  {placement: 'bottom', rtl: true, x: 75, y: 130},
  {placement: 'left', rtl: false, x: 10, y: 85},
  {placement: 'right', rtl: true, x: 150, y: 85},
] as const)(
  'offset() moves $placement along both axes (rtl: $rtl)',
  async ({placement, rtl, x, y}) => {
    const middleware = [offset({mainAxis: 10, crossAxis: 5})];
    expect(await position(placement, middleware, {rtl})).toMatchObject({x, y});
  },
);

test.each([
  {placement: 'bottom-start', rtl: false, width: 200, height: 180},
  {placement: 'bottom-start', rtl: true, width: 140, height: 180},
  {placement: 'bottom-end', rtl: false, width: 140, height: 180},
  {placement: 'bottom-end', rtl: true, width: 200, height: 180},
  {placement: 'right-start', rtl: true, width: 160, height: 200},
  {placement: 'left-end', rtl: false, width: 100, height: 120},
] as const)(
  'size() measures the space for $placement (rtl: $rtl)',
  async ({placement, rtl, width, height}) => {
    const apply = vi.fn();
    await position(placement, [size({apply})], {rtl});
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply.mock.calls[0][0]).toMatchObject({
      availableWidth: width,
      availableHeight: height,
    });
  },
);

test.each([
  {placement: 'bottom-start', mainAxis: true, width: 300, height: 180},
  {placement: 'bottom-start', mainAxis: false, width: 200, height: 180},
  {placement: 'right-start', mainAxis: true, width: 160, height: 300},
  {placement: 'right-start', mainAxis: false, width: 160, height: 200},
] as const)(
  'size() uses the axis that shift() can move $placement on (mainAxis: $mainAxis)',
  async ({placement, mainAxis, width, height}) => {
    const apply = vi.fn();
    await position(placement, [shift({mainAxis}), size({apply})]);
    expect(apply.mock.calls[0][0]).toMatchObject({
      availableWidth: width,
      availableHeight: height,
    });
  },
);

test.each([
  {crossAxis: true, expected: 'right'},
  {crossAxis: 'alignment', expected: 'bottom'},
] as const)(
  'flip() changes axis for an alignment overflow (crossAxis: $crossAxis)',
  async ({crossAxis, expected}) => {
    const middleware = [
      flip({crossAxis, fallbackPlacements: ['top', 'right']}),
    ];
    const {placement} = await position('bottom', middleware, {x: 0});
    expect(placement).toBe(expected);
  },
);

test.each([
  {x: 100, y: 100, hidden: false, offsets: [-120, -200, -200, -140]},
  {x: -50, y: 100, hidden: true, offsets: [-120, -350, -200, 10]},
  {x: 100, y: -25, hidden: true, offsets: [5, -200, -325, -140]},
])(
  'hide() measures a reference at $x, $y',
  async ({x, y, hidden, offsets: [top, right, bottom, left]}) => {
    const {middlewareData} = await position('bottom', [hide()], {x, y});
    expect(middlewareData.hide).toEqual({
      referenceHidden: hidden,
      referenceHiddenOffsets: {top, right, bottom, left},
    });
  },
);

describe('limitShift()', () => {
  const limit = (
    placement: Placement,
    coords: {x: number; y: number},
    options?: Parameters<typeof limitShift>[0],
    offsetData = {x: 0, y: 0},
  ) =>
    limitShift(options).fn({
      ...coords,
      placement,
      rects: {
        reference: {x: 100, y: 100, width: 40, height: 20},
        floating: {x: 0, y: 0, width: 80, height: 60},
      },
      middlewareData: {offset: offsetData},
    } as MiddlewareState);

  test.each([
    {placement: 'bottom', by: {x: 0, y: 10}, min: [20, 40], max: [140, 130]},
    {placement: 'top', by: {x: 0, y: -10}, min: [20, 30], max: [140, 120]},
    {placement: 'right', by: {x: 10, y: 0}, min: [20, 40], max: [150, 120]},
    {placement: 'left', by: {x: -10, y: 0}, min: [10, 40], max: [140, 120]},
  ] as const)(
    'keeps $placement attached to the reference',
    ({placement, by, min, max}) => {
      const start = limit(placement, {x: -500, y: -500}, {}, by);
      expect([start.x, start.y]).toEqual(min);
      const end = limit(placement, {x: 500, y: 500}, {}, by);
      expect([end.x, end.y]).toEqual(max);
    },
  );

  test.each([
    {placement: 'bottom', axis: 'x', below: 220, above: -60},
    {placement: 'right', axis: 'y', below: 240, above: -80},
  ] as const)(
    'uses the limit that $placement crosses when a large offset inverts them',
    ({placement, axis, below, above}) => {
      expect(limit(placement, {x: 100, y: 100}, {offset: 200})[axis]).toBe(
        below,
      );
      expect(limit(placement, {x: 300, y: 300}, {offset: 200})[axis]).toBe(
        above,
      );
    },
  );
});
