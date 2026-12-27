import {afterEach, expect, test} from 'vitest';

import {computePosition, platform} from '../../src';

afterEach(() => {
  document.body.removeAttribute('style');
  document.body.replaceChildren();
});

test('a fixed element in a transformed <body> uses <body> as its offset parent', async () => {
  const floating = document.createElement('div');
  floating.style.position = 'fixed';
  document.body.style.transform = 'translateX(24px)';
  document.body.append(floating);
  expect(await platform.getOffsetParent?.(floating)).toBe(document.body);
});

test('a fixed element in an untransformed <body> uses the window as its offset parent', async () => {
  const floating = document.createElement('div');
  floating.style.position = 'fixed';
  document.body.append(floating);
  expect(await platform.getOffsetParent?.(floating)).toBe(window);
});

// Positions need real layout, so these only run in the browser test
// environment (`pnpm test:browser`). Under jsdom they are skipped.
const inBrowser = typeof IntersectionObserver === 'function';

const bodyStyles = [
  'margin:0;transform:translate(24px,17px)',
  'margin:20px 0 0 12px;filter:blur(0)',
  'margin:20px 0 0 12px;content-visibility:auto',
];

for (const bodyStyle of bodyStyles) {
  for (const strategy of ['absolute', 'fixed'] as const) {
    test.runIf(inBrowser)(
      `${strategy} floating element lines up with its reference in a <body> with ${bodyStyle}`,
      async () => {
        document.body.style.cssText = bodyStyle;
        const reference = document.createElement('div');
        reference.style.cssText =
          'margin-top:50px;margin-left:30px;width:70px;height:24px';
        const floating = document.createElement('div');
        floating.style.cssText = `position:${strategy};width:90px;height:30px`;
        document.body.append(reference, floating);

        const {x, y} = await computePosition(reference, floating, {
          placement: 'bottom-start',
          strategy,
        });
        Object.assign(floating.style, {left: `${x}px`, top: `${y}px`});

        const referenceRect = reference.getBoundingClientRect();
        const floatingRect = floating.getBoundingClientRect();
        expect(floatingRect.left).toBeCloseTo(referenceRect.left);
        expect(floatingRect.top).toBeCloseTo(referenceRect.bottom);
      },
    );
  }
}
