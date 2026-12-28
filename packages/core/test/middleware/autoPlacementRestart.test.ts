import {expect, test} from 'vitest';

import {autoPlacement, computePosition} from '../../src';

test('restarts cleanly when an earlier middleware changes placement and rects mid-cycle', async () => {
  const floatingDimensions = {width: 20, height: 20};
  let runs = 0;
  let mutated = false;

  const {placement, y} = await computePosition(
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

  expect(runs).toBeLessThan(20);
  expect(placement).toBe('right');
  expect(y).toBe(32.5);
});

test('restarts cleanly when derived allowedPlacements changes mid-cycle', async () => {
  let runs = 0;
  let narrowed = false;

  const {placement} = await computePosition(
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

  expect(runs).toBeLessThan(20);
  expect(placement).toBe('right');
});

test('picks the first fitting candidate in a normal run without extra restarts', async () => {
  let apRuns = 0;

  const {placement} = await computePosition(
    {},
    {},
    {
      placement: 'top',
      middleware: [
        {
          name: 'countAP',
          fn(state) {
            if (state.placement === 'top') {
              apRuns++;
            }
            return {};
          },
        },
        autoPlacement({allowedPlacements: ['top', 'bottom']}),
      ],
      platform: {
        getElementRects: () => ({
          reference: {x: 40, y: 40, width: 20, height: 20},
          floating: {x: 0, y: 0, width: 20, height: 20},
        }),
        getClippingRect: () => ({x: 0, y: 0, width: 100, height: 100}),
        getDimensions: () => ({width: 20, height: 20}),
      },
    },
  );

  expect(placement).toBe('top');
  expect(apRuns).toBe(2);
});
