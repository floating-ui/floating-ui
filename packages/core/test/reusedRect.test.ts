import {computePosition, flip} from '../src';

test('keeps the clipping bounds when the platform reuses a rect', async () => {
  const scratch = {x: 0, y: 0, width: 0, height: 0};
  const result = await computePosition(
    {},
    {},
    {
      middleware: [flip()],
      platform: {
        getElementRects: () => ({
          reference: {x: 40, y: 75, width: 20, height: 15},
          floating: {x: 0, y: 0, width: 40, height: 40},
        }),
        getOffsetParent: () => ({}),
        isElement: () => true,
        getScale: () => {
          Object.assign(scratch, {x: 0, y: 0, width: 100, height: 100});
          return {x: 1, y: 1};
        },
        getDimensions: () => ({width: 40, height: 40}),
        getClippingRect: () =>
          Object.assign(scratch, {x: 0, y: 0, width: 100, height: 100}),
        convertOffsetParentRelativeRectToViewportRelativeRect: ({rect}) =>
          Object.assign(scratch, rect),
      },
    },
  );
  expect(result).toMatchObject({placement: 'top', y: 35});
});
