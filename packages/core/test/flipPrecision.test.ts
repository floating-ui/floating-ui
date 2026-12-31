import {computePosition, flip} from '../src';

test.each([
  {bottom: 3e-14, expected: 'bottom'},
  {bottom: 0.125, expected: 'top'},
])(
  'an overflow of $bottom px places the element on the $expected',
  async ({bottom, expected}) => {
    const {placement} = await computePosition(
      {},
      {},
      {
        placement: 'bottom',
        middleware: [flip()],
        platform: {
          getElementRects: () => ({
            reference: {x: 0, y: 0, width: 10, height: 10},
            floating: {x: 0, y: 0, width: 10, height: 10},
          }),
          getDimensions: () => ({width: 10, height: 10}),
          getClippingRect: () => ({x: 0, y: 0, width: 0, height: 0}),
          detectOverflow: async (state) => ({
            top: -10,
            right: -10,
            bottom: state.placement === 'bottom' ? bottom : -10,
            left: -10,
          }),
        },
      },
    );
    expect(placement).toBe(expected);
  },
);
