import {computePosition} from '../src';
import type {Placement} from '@floating-ui/utils';
import {flip} from '../src/middleware/flip';

test('keeps fallback placements when overlapping calls reuse an array', async () => {
  const scratch: Placement[] = [];
  const position = (fallback: Placement) =>
    computePosition(
      {},
      {},
      {
        placement: 'bottom',
        platform: {
          getElementRects: () => ({
            reference: {x: 0, y: 0, width: 10, height: 10},
            floating: {x: 0, y: 0, width: 10, height: 10},
          }),
          getDimensions: () => ({width: 10, height: 10}),
          getClippingRect: () => ({x: 0, y: 0, width: 0, height: 0}),
          detectOverflow: async ({placement}: any) => {
            const value = placement === 'bottom' ? 10 : -10;
            return {top: value, right: value, bottom: value, left: value};
          },
        } as any,
        middleware: [
          flip(() => {
            scratch[0] = fallback;
            return {fallbackPlacements: scratch};
          }),
        ],
      },
    );
  const results = await Promise.all([position('top'), position('left')]);
  expect(results.map(({placement}) => placement)).toEqual(['top', 'left']);
});
