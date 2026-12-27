import {arrow, computePosition, shift} from '../src';

test.each(['shift', 'arrow'])(
  'keeps padding local to each concurrent %s call',
  async (name) => {
    const scratch = {left: 0};

    function position(left: number) {
      const getPadding = () => Object.assign(scratch, {left});
      return computePosition(
        {},
        {},
        {
          placement: 'bottom-start',
          middleware: [
            name === 'shift'
              ? shift(() => ({padding: getPadding()}))
              : arrow(() => ({element: {}, padding: getPadding()})),
          ],
          platform: {
            getElementRects: () => ({
              reference: {x: 0, y: 0, width: 10, height: 10},
              floating: {x: 0, y: 0, width: 100, height: 40},
            }),
            getDimensions: () => ({width: 10, height: 10}),
            getClippingRect: () => ({x: 0, y: 0, width: 200, height: 200}),
          },
        },
      );
    }

    const results = await Promise.all([position(10), position(20)]);
    expect(
      results.map(({x, middlewareData}) =>
        name === 'shift' ? x : middlewareData.arrow?.x,
      ),
    ).toEqual([10, 20]);
  },
);
