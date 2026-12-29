import {afterEach, expect, test} from 'vitest';

import {computePosition, detectOverflow, platform} from '../../src';

const html = document.documentElement;

afterEach(() => {
  html.removeAttribute('style');
  document.body.removeAttribute('style');
  document.body.replaceChildren();
  window.scrollTo(0, 0);
});

// Positions need real layout, so these only run in the browser test
// environment (`pnpm test:browser`). Under jsdom they are skipped.
const inBrowser = typeof IntersectionObserver === 'function';

function setup(htmlStyle: string, strategy: 'absolute' | 'fixed') {
  html.style.cssText = htmlStyle;
  const reference = document.createElement('div');
  reference.style.cssText =
    'margin-top:50px;margin-left:30px;width:70px;height:24px';
  const floating = document.createElement('div');
  floating.style.cssText = `position:${strategy};width:90px;height:30px`;
  const spacer = document.createElement('div');
  spacer.style.cssText = 'width:3000px;height:3000px';
  document.body.append(reference, floating, spacer);
  window.scrollTo(10, 20);
  return {reference, floating};
}

const staticStyles = [
  'margin-top:32px',
  'margin-left:40px',
  'max-width:200px;margin:0 auto',
  'margin:32px 0 0 40px;zoom:2',
];

for (const htmlStyle of staticStyles) {
  for (const strategy of ['absolute', 'fixed'] as const) {
    test.runIf(inBrowser)(
      `${strategy} floating element lines up with its reference in an <html> with ${htmlStyle}`,
      async () => {
        const {reference, floating} = setup(htmlStyle, strategy);
        let overflow = {top: 0, left: 0};
        const {x, y} = await computePosition(reference, floating, {
          placement: 'bottom-start',
          strategy,
          middleware: [
            {
              name: 'overflow',
              async fn(state) {
                overflow = await detectOverflow(state);
                return {};
              },
            },
          ],
        });
        Object.assign(floating.style, {left: `${x}px`, top: `${y}px`});

        const referenceRect = reference.getBoundingClientRect();
        const floatingRect = floating.getBoundingClientRect();
        expect(floatingRect.left).toBeCloseTo(referenceRect.left);
        expect(floatingRect.top).toBeCloseTo(referenceRect.bottom);

        // The detected overflow has to match where the element really is.
        const zoom = (floating as any).currentCSSZoom || 1;
        expect(-overflow.left * zoom).toBeCloseTo(floatingRect.left);
        expect(-overflow.top * zoom).toBeCloseTo(floatingRect.top);
      },
    );
  }
}

// Here the <html> is the containing block, so its margins do count.
for (const htmlStyle of [
  'margin:32px 0 0 40px;position:relative',
  'margin:32px 0 0 40px;transform:translateX(0)',
]) {
  test.runIf(inBrowser)(
    `absolute floating element lines up with its reference in an <html> with ${htmlStyle}`,
    async () => {
      const {reference, floating} = setup(htmlStyle, 'absolute');
      const {x, y} = await computePosition(reference, floating, {
        placement: 'bottom-start',
      });
      Object.assign(floating.style, {left: `${x}px`, top: `${y}px`});

      const referenceRect = reference.getBoundingClientRect();
      const floatingRect = floating.getBoundingClientRect();
      expect(floatingRect.left).toBeCloseTo(referenceRect.left);
      expect(floatingRect.top).toBeCloseTo(referenceRect.bottom);
    },
  );
}

test.runIf(inBrowser)(
  'the document boundary ignores the margin of a static <html>',
  async () => {
    const {floating} = setup('margin-left:40px', 'absolute');
    const {x, y} = await platform.getClippingRect({
      element: floating,
      boundary: [],
      rootBoundary: 'document',
      strategy: 'absolute',
    });
    expect(x).toBeCloseTo(-window.scrollX);
    expect(y).toBeCloseTo(-window.scrollY);
  },
);
