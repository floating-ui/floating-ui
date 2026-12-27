import {computePosition, inline} from '../../src';

// Cross-iframe inline layout needs a real browser engine, so these tests only
// run under `pnpm test:browser`. Under jsdom they are skipped.
const inBrowser = typeof IntersectionObserver === 'function';

function createScaledIframeFixture() {
  const iframe = document.createElement('iframe');
  iframe.style.cssText =
    'position: absolute; left: 150px; top: 100px; width: 210px; height: 130px; border: 5px solid black; padding: 10px; box-sizing: content-box; transform: scale(1.25); transform-origin: 0 0;';

  const floating = document.createElement('div');
  floating.style.cssText = 'position: absolute; width: 60px; height: 30px;';

  document.body.append(iframe, floating);

  const iframeDoc = iframe.contentDocument!;
  iframeDoc.body.style.cssText =
    'margin: 0; padding: 0; font: 16px/20px sans-serif;';

  const singleLine = iframeDoc.createElement('span');
  singleLine.textContent = 'Single';

  const wrapper = iframeDoc.createElement('div');
  wrapper.style.cssText = 'width: 120px; margin-top: 20px;';
  const prefix = iframeDoc.createTextNode('Intro text ');
  const multiLine = iframeDoc.createElement('span');
  multiLine.textContent = 'inline link wrapping across two lines';
  wrapper.append(prefix, multiLine);

  iframeDoc.body.append(singleLine, wrapper);

  return {
    iframe,
    floating,
    singleLine,
    multiLine,
    cleanup() {
      iframe.remove();
      floating.remove();
    },
  };
}

test.runIf(inBrowser)(
  'inline() keeps single-line and multi-line references positioned inside a scaled iframe',
  async () => {
    const {iframe, floating, singleLine, multiLine, cleanup} =
      createScaledIframeFixture();

    try {
      const withoutInline = await computePosition(singleLine, floating, {
        placement: 'bottom',
      });
      const withInline = await computePosition(singleLine, floating, {
        placement: 'bottom',
        middleware: [inline()],
      });

      expect(withInline.x).toBeCloseTo(withoutInline.x, 2);
      expect(withInline.y).toBeCloseTo(withoutInline.y, 2);

      const lineRects = Array.from(multiLine.getClientRects()).sort(
        (a, b) => a.top - b.top,
      );
      expect(lineRects.length).toBeGreaterThanOrEqual(2);

      const firstLine = lineRects[0];
      const lastLine = lineRects[lineRects.length - 1];
      const iframeRect = iframe.getBoundingClientRect();
      const iframeScale = 1.25;
      const originX = iframeRect.left + (5 + 10) * iframeScale;
      const originY = iframeRect.top + (5 + 10) * iframeScale;

      const bottomPos = await computePosition(multiLine, floating, {
        placement: 'bottom',
        middleware: [inline()],
      });
      expect(bottomPos.x).toBeCloseTo(
        originX +
          ((lastLine.left + lastLine.right) / 2) * iframeScale -
          floating.offsetWidth / 2,
        2,
      );
      expect(bottomPos.y).toBeCloseTo(
        originY + lastLine.bottom * iframeScale,
        2,
      );

      const topPos = await computePosition(multiLine, floating, {
        placement: 'top',
        middleware: [inline()],
      });
      expect(topPos.x).toBeCloseTo(
        originX +
          ((firstLine.left + firstLine.right) / 2) * iframeScale -
          floating.offsetWidth / 2,
        2,
      );
      expect(topPos.y).toBeCloseTo(
        originY + firstLine.top * iframeScale - floating.offsetHeight,
        2,
      );
    } finally {
      cleanup();
    }
  },
);

test.runIf(inBrowser)(
  'inline() preserves contextElement for a virtual reference inside an iframe',
  async () => {
    const {iframe, floating, multiLine, cleanup} = createScaledIframeFixture();

    try {
      const lineRects = Array.from(multiLine.getClientRects()).sort(
        (a, b) => a.top - b.top,
      );
      expect(lineRects.length).toBeGreaterThanOrEqual(2);

      const lastLine = lineRects[lineRects.length - 1];
      const iframeRect = iframe.getBoundingClientRect();
      const iframeScale = 1.25;
      const originX = iframeRect.left + (5 + 10) * iframeScale;
      const originY = iframeRect.top + (5 + 10) * iframeScale;

      const virtualReference = {
        getBoundingClientRect: () => multiLine.getBoundingClientRect(),
        getClientRects: () => multiLine.getClientRects(),
        contextElement: multiLine,
      };

      const virtualPos = await computePosition(virtualReference, floating, {
        placement: 'bottom',
        middleware: [inline()],
      });

      expect(virtualPos.x).toBeCloseTo(
        originX +
          ((lastLine.left + lastLine.right) / 2) * iframeScale -
          floating.offsetWidth / 2,
        2,
      );
      expect(virtualPos.y).toBeCloseTo(
        originY + lastLine.bottom * iframeScale,
        2,
      );
    } finally {
      cleanup();
    }
  },
);
