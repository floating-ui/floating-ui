import {computePosition, detectOverflow} from '../../src';
import type {Middleware} from '../../src';

// These need real layout, transforms and CSS zoom, so they only run in the
// browser.
const inBrowser = typeof IntersectionObserver === 'function';

async function measureReferenceOverflow({
  transform,
  reference: referenceStyle,
  zoom = 1,
}: {
  transform: string;
  reference: Partial<CSSStyleDeclaration>;
  zoom?: number;
}) {
  const parent = document.createElement('div');
  Object.assign(parent.style, {
    position: 'relative',
    overflow: 'hidden',
    width: '200px',
    height: '200px',
    transform,
    transformOrigin: 'top left',
  });

  const reference = document.createElement('div');
  Object.assign(reference.style, {position: 'absolute', ...referenceStyle});

  const floating = document.createElement('div');
  Object.assign(floating.style, {
    position: 'absolute',
    width: '20px',
    height: '20px',
    zoom: `${zoom}`,
  });

  parent.append(reference, floating);
  document.body.append(parent);

  const measure: Middleware = {
    name: 'measure',
    async fn(state) {
      return {
        data: await detectOverflow(state, {
          elementContext: 'reference',
          boundary: parent,
        }),
      };
    },
  };

  try {
    const {middlewareData} = await computePosition(reference, floating, {
      strategy: 'absolute',
      middleware: [measure],
    });
    return middlewareData.measure;
  } finally {
    parent.remove();
  }
}

// An axis of zero length has no measurable scale, so it must take the offset
// parent's scale for that axis, not the ratio of the other axis.
for (const width of [0, 1]) {
  test.runIf(inBrowser)(
    `reports right overflow in local pixels for a ${width}px-wide reference under scaleX(2)`,
    async () => {
      const overflow = await measureReferenceOverflow({
        transform: 'scaleX(2)',
        reference: {
          left: `${208 - width}px`,
          top: '0',
          width: `${width}px`,
          height: '20px',
        },
      });
      expect(overflow.right).toBeCloseTo(8, 1);
    },
  );
}

for (const height of [0, 1]) {
  test.runIf(inBrowser)(
    `reports bottom overflow in local pixels for a ${height}px-tall reference under scaleY(2)`,
    async () => {
      const overflow = await measureReferenceOverflow({
        transform: 'scaleY(2)',
        reference: {
          left: '0',
          top: `${208 - height}px`,
          width: '20px',
          height: `${height}px`,
        },
      });
      expect(overflow.bottom).toBeCloseTo(8, 1);
    },
  );
}

// With CSS zoom on the floating element, overflow is expressed in its zoom
// space on both axes, including the one inferred for a zero-length reference.
for (const width of [0, 1]) {
  test.runIf(inBrowser)(
    `includes the floating element's CSS zoom for a ${width}px-wide reference under scaleX(2)`,
    async () => {
      const overflow = await measureReferenceOverflow({
        transform: 'scaleX(2)',
        reference: {
          left: `${208 - width}px`,
          top: '0',
          width: `${width}px`,
          height: '20px',
        },
        zoom: 2,
      });
      expect(overflow.right).toBeCloseTo(4, 1);
    },
  );
}

for (const height of [0, 1]) {
  test.runIf(inBrowser)(
    `includes the floating element's CSS zoom for a ${height}px-tall reference under scaleY(2)`,
    async () => {
      const overflow = await measureReferenceOverflow({
        transform: 'scaleY(2)',
        reference: {
          left: '0',
          top: `${208 - height}px`,
          width: '20px',
          height: `${height}px`,
        },
        zoom: 2,
      });
      expect(overflow.bottom).toBeCloseTo(4, 1);
    },
  );
}
