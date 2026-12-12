import {arrow, autoPlacement, computePosition, size} from '../../src';
import {getPlacementList} from '../../src/middleware/autoPlacement';

test('checks remaining placements after consecutive duplicates', async () => {
  const {placement} = await computePosition(
    {},
    {},
    {
      placement: 'top',
      middleware: [
        autoPlacement({allowedPlacements: ['top', 'top', 'bottom']}),
      ],
      platform: {
        getElementRects: () => ({
          reference: {x: 0, y: 0, width: 10, height: 10},
          floating: {x: 0, y: 0, width: 5, height: 5},
        }),
        getClippingRect: () => ({x: 0, y: 0, width: 100, height: 100}),
        getDimensions: () => ({width: 5, height: 5}),
      },
    },
  );

  expect(placement).toBe('bottom');
});

test('keeps the last placement when size() resets rects', async () => {
  const floatingDimensions = {width: 50, height: 50};

  const {placement, middlewareData} = await computePosition(
    {},
    {},
    {
      placement: 'bottom',
      middleware: [
        autoPlacement(),
        size({
          apply({availableWidth}) {
            floatingDimensions.width = availableWidth;
          },
        }),
      ],
      platform: {
        getElementRects: () => ({
          reference: {x: 350, y: 200, width: 50, height: 50},
          floating: {x: 0, y: 0, ...floatingDimensions},
        }),
        getClippingRect: () => ({x: 0, y: 0, width: 500, height: 500}),
        getDimensions: () => ({...floatingDimensions}),
      },
    },
  );

  expect(placement).toBe('left');
  expect(floatingDimensions.width).toBe(350);
  expect(middlewareData.autoPlacement?.index).toBe(4);
  expect(
    middlewareData.autoPlacement?.overflows.map((d) => d.placement),
  ).toEqual(['top', 'right', 'bottom', 'left']);
});

test('does not re-run detectOverflow when arrow() resets with alignmentOffset', async () => {
  const arrowElement = {};
  let getClippingRectCalls = 0;

  const {placement, middlewareData} = await computePosition(
    {},
    {},
    {
      placement: 'top-start',
      middleware: [
        autoPlacement({
          crossAxis: true,
          allowedPlacements: ['top-start', 'bottom-start'],
        }),
        arrow({element: arrowElement, padding: 15}),
      ],
      platform: {
        getElementRects: () => ({
          reference: {x: 5, y: 100, width: 10, height: 10},
          floating: {x: 0, y: 0, width: 100, height: 50},
        }),
        getClippingRect: () => {
          getClippingRectCalls++;
          return {x: 0, y: 0, width: 200, height: 220};
        },
        getDimensions: (el) =>
          el === arrowElement
            ? {width: 10, height: 10}
            : {width: 100, height: 50},
      },
    },
  );

  expect(placement).toBe('bottom-start');
  expect(middlewareData.arrow?.alignmentOffset).toBe(-15);
  expect(getClippingRectCalls).toBe(2);
  expect(middlewareData.autoPlacement?.index).toBe(2);
  expect(
    middlewareData.autoPlacement?.overflows.map((d) => d.placement),
  ).toEqual(['top-start', 'bottom-start']);
});

test('records middlewareData when only one allowedPlacement is specified', async () => {
  const {placement, middlewareData} = await computePosition(
    {},
    {},
    {
      placement: 'bottom',
      middleware: [autoPlacement({allowedPlacements: ['bottom']})],
      platform: {
        getElementRects: () => ({
          reference: {x: 20, y: 20, width: 10, height: 10},
          floating: {x: 0, y: 0, width: 20, height: 20},
        }),
        getClippingRect: () => ({x: 0, y: 0, width: 100, height: 100}),
        getDimensions: () => ({width: 20, height: 20}),
      },
    },
  );

  expect(placement).toBe('bottom');
  expect(middlewareData.autoPlacement).toEqual({
    index: 1,
    overflows: [
      {
        placement: 'bottom',
        overflows: [-50, -15, -65],
      },
    ],
  });
});

test('restarts cleanly when an earlier middleware changes placement and rects mid-cycle', async () => {
  const floatingDimensions = {width: 20, height: 20};
  let runs = 0;
  let mutated = false;

  const {placement, y, middlewareData} = await computePosition(
    {},
    {},
    {
      placement: 'top',
      middleware: [
        {
          name: 'mutateMidCycle',
          fn({middlewareData}) {
            runs++;
            if (middlewareData.autoPlacement?.index === 1 && !mutated) {
              mutated = true;
              floatingDimensions.height = 65;
              return {reset: {placement: 'left', rects: true}};
            }
            return {};
          },
        },
        autoPlacement({allowedPlacements: ['top', 'right', 'bottom']}),
      ],
      platform: {
        getElementRects: () => ({
          reference: {x: 50, y: 60, width: 10, height: 10},
          floating: {x: 0, y: 0, ...floatingDimensions},
        }),
        getClippingRect: () => ({x: 0, y: 0, width: 100, height: 100}),
        getDimensions: () => ({...floatingDimensions}),
      },
    },
  );

  expect(placement).toBe('right');
  expect(y).toBe(32.5);
  expect(runs).toBe(7);
  expect(middlewareData.autoPlacement?.index).toBe(3);
  expect(
    middlewareData.autoPlacement?.overflows.map((d) => d.placement),
  ).toEqual(['top', 'right', 'bottom']);
  expect(middlewareData.autoPlacement?.overflows[0]?.overflows[0]).toBe(5);
});

test('restarts cleanly when derived allowedPlacements changes mid-cycle', async () => {
  let runs = 0;
  let narrowed = false;

  const {placement, middlewareData} = await computePosition(
    {},
    {},
    {
      placement: 'top',
      middleware: [
        {
          name: 'tracker',
          fn() {
            runs++;
            return {};
          },
        },
        autoPlacement(({middlewareData}) => {
          if (middlewareData.autoPlacement?.index === 1) {
            narrowed = true;
          }
          return {
            allowedPlacements: narrowed
              ? ['bottom', 'right']
              : ['top', 'bottom'],
          };
        }),
      ],
      platform: {
        getElementRects: () => ({
          reference: {x: 30, y: 70, width: 10, height: 10},
          floating: {x: 0, y: 0, width: 20, height: 20},
        }),
        getClippingRect: () => ({x: 0, y: 0, width: 100, height: 100}),
        getDimensions: () => ({width: 20, height: 20}),
      },
    },
  );

  expect(placement).toBe('right');
  expect(runs).toBe(4);
  expect(middlewareData.autoPlacement?.index).toBe(2);
  expect(
    middlewareData.autoPlacement?.overflows.map((d) => d.placement),
  ).toEqual(['bottom', 'right']);
});

test('base placement', () => {
  expect(
    getPlacementList(null, false, [
      'top',
      'bottom',
      'left',
      'right',
      'top-start',
      'right-end',
    ]),
  ).toEqual(['top', 'bottom', 'left', 'right']);
});

test('start alignment without auto alignment', () => {
  expect(
    getPlacementList('start', false, [
      'top',
      'bottom',
      'left',
      'right',
      'top-start',
      'right-end',
      'left-start',
    ]),
  ).toEqual(['top-start', 'left-start']);
});

test('start alignment with auto alignment', () => {
  expect(
    getPlacementList('start', true, [
      'top',
      'bottom',
      'left',
      'right',
      'top-start',
      'right-end',
      'left-start',
    ]),
  ).toEqual(['top-start', 'left-start', 'right-end']);
});

test('end alignment without auto alignment', () => {
  expect(
    getPlacementList('end', false, [
      'top',
      'bottom',
      'left',
      'right',
      'top-start',
      'right-end',
      'left-start',
    ]),
  ).toEqual(['right-end']);
});

test('end alignment with auto alignment', () => {
  expect(
    getPlacementList('end', true, [
      'top',
      'bottom',
      'left',
      'right',
      'top-start',
      'right-end',
      'left-start',
    ]),
  ).toEqual(['right-end', 'top-start', 'left-start']);
});
