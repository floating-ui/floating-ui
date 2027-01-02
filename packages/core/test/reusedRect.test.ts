import type {Rect} from '@floating-ui/utils';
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

function getterRect(rect: Rect): Rect {
  class GetterRect {
    get x() {
      return rect.x;
    }

    get y() {
      return rect.y;
    }

    get width() {
      return rect.width;
    }

    get height() {
      return rect.height;
    }
  }

  return new GetterRect();
}

describe.each(['none', 'measured', 'provided'] as const)(
  'element rects with %s reset',
  (reset) => {
    test.each(['fresh', 'reference', 'floating', 'getters'] as const)(
      'keeps %s element rectangles stable across measurements',
      async (reuse) => {
        const referenceRect = {x: 20, y: 30, width: 10, height: 10};
        const floatingRect = {x: 0, y: 0, width: 6, height: 4};
        const clippingRect = {x: 0, y: 0, width: 100, height: 100};
        const scratch = {x: 0, y: 0, width: 0, height: 0};
        const getElementRects = () => ({
          reference:
            reuse === 'reference'
              ? Object.assign(scratch, referenceRect)
              : reuse === 'getters'
                ? getterRect(referenceRect)
                : {...referenceRect},
          floating:
            reuse === 'floating'
              ? Object.assign(scratch, floatingRect)
              : reuse === 'getters'
                ? getterRect(floatingRect)
                : {...floatingRect},
        });

        const result = await computePosition(
          {},
          {},
          {
            placement: 'bottom',
            platform: {
              getElementRects,
              getClippingRect: () =>
                reuse === 'reference' || reuse === 'floating'
                  ? Object.assign(scratch, clippingRect)
                  : {...clippingRect},
              getDimensions: () => ({width: 6, height: 4}),
            },
            middleware: [
              {
                name: 'reflow',
                fn({middlewareData}) {
                  if (reset !== 'none' && !middlewareData.reflow?.done) {
                    return {
                      data: {done: true},
                      reset: {
                        rects: reset === 'measured' ? true : getElementRects(),
                      },
                    };
                  }

                  return {};
                },
              },
              {
                name: 'measure',
                async fn(state) {
                  const reference = await state.platform.detectOverflow(state, {
                    elementContext: 'reference',
                  });
                  const floating = await state.platform.detectOverflow(state, {
                    elementContext: 'floating',
                  });

                  return {data: {reference, floating}};
                },
              },
              {
                name: 'verifyRects',
                fn({rects}) {
                  const read = ({x, y, width, height}: Rect): Rect => ({
                    x,
                    y,
                    width,
                    height,
                  });

                  return {
                    data: {
                      reference: read(rects.reference),
                      floating: read(rects.floating),
                    },
                  };
                },
              },
            ],
          },
        );

        expect(result).toMatchObject({
          x: 22,
          y: 40,
          middlewareData: {
            measure: {
              reference: {top: -30, right: -70, bottom: -60, left: -20},
              floating: {top: -40, right: -72, bottom: -56, left: -22},
            },
            verifyRects: {
              reference: referenceRect,
              floating: floatingRect,
            },
          },
        });
      },
    );
  },
);
