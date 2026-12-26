import {computePosition, shift, size} from '../../src';
import type {Dimensions, Placement, ShiftOptions} from '../../src';

async function getAvailableSize(
  placement: Placement,
  shiftOptions?: ShiftOptions,
  rtl = false,
) {
  const floating = {x: 0, y: 0, width: 80, height: 80};
  let availableSize: Dimensions | undefined;

  await computePosition(
    {},
    {},
    {
      placement,
      platform: {
        getElementRects: () => ({
          reference: {x: 10, y: 10, width: 20, height: 20},
          floating,
        }),
        getClippingRect: () => ({x: 0, y: 0, width: 100, height: 100}),
        getDimensions: () => floating,
        isRTL: () => rtl,
      },
      middleware: [
        shiftOptions && shift(shiftOptions),
        size({
          padding: shiftOptions?.padding,
          apply({availableWidth, availableHeight}) {
            availableSize = {width: availableWidth, height: availableHeight};
          },
        }),
      ],
    },
  );

  return availableSize;
}

const crossAxisOnly = {mainAxis: false, crossAxis: true};

test.each(['top', 'bottom', 'left', 'right'] as const)(
  'stays centered for %s when shift.mainAxis is disabled',
  async (placement) => {
    // The reference center is 20px from the top and left clipping edges.
    const vertical = placement === 'top' || placement === 'bottom';
    expect(await getAvailableSize(placement, crossAxisOnly)).toEqual(
      vertical ? {width: 40, height: 100} : {width: 100, height: 40},
    );
  },
);

test('disabling both shift axes has the same effect as omitting shift', async () => {
  expect(await getAvailableSize('bottom', {mainAxis: false})).toEqual(
    await getAvailableSize('bottom'),
  );
});

test('can fill both axes when both shift axes are enabled', async () => {
  expect(await getAvailableSize('bottom', {crossAxis: true})).toEqual({
    width: 100,
    height: 100,
  });
});

test('respects edge alignment and padding in RTL', async () => {
  const options = {...crossAxisOnly, padding: 5};
  expect(await getAvailableSize('bottom-start', options, true)).toEqual({
    width: 25,
    height: 90,
  });
});
