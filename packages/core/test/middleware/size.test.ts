import {computePosition, size} from '../../src';

test('resets when `apply` changes the live rect of a custom platform', async () => {
  const floating = {x: 0, y: 0, width: 30, height: 30};

  const {x} = await computePosition({}, floating, {
    platform: {
      getElementRects: () => ({
        reference: {x: 50, y: 50, width: 10, height: 10},
        floating,
      }),
      getDimensions: () => floating,
      getClippingRect: () => ({x: 0, y: 0, width: 100, height: 100}),
    },
    middleware: [
      size({
        apply({elements}) {
          elements.floating.width = 20;
        },
      }),
    ],
  });

  expect(x).toBe(45);
});
