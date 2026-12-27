import {computePosition, hide, shift} from '../../src';

function rect(el: Element) {
  return el.getBoundingClientRect();
}

test('anchors an absolutely positioned floating element that has its own CSS zoom', async () => {
  const wrap = document.createElement('div');
  wrap.style.position = 'relative';
  wrap.style.margin = '40px';
  wrap.style.height = '400px';

  const reference = document.createElement('div');
  reference.style.position = 'absolute';
  reference.style.left = '200px';
  reference.style.top = '200px';
  reference.style.width = '80px';
  reference.style.height = '30px';

  const floating = document.createElement('div');
  floating.style.position = 'absolute';
  floating.style.width = '60px';
  floating.style.height = '20px';
  floating.style.zoom = '1.5';

  wrap.append(reference, floating);
  document.body.append(wrap);

  try {
    const {x, y} = await computePosition(reference, floating, {
      placement: 'bottom-start',
      strategy: 'absolute',
    });
    floating.style.left = x + 'px';
    floating.style.top = y + 'px';

    const rr = rect(reference);
    const fr = rect(floating);
    expect(fr.left - rr.left).toBeCloseTo(0, 1);
    expect(fr.top - rr.bottom).toBeCloseTo(0, 1);

    const centered = await computePosition(reference, floating, {
      placement: 'bottom',
      strategy: 'absolute',
    });
    floating.style.left = centered.x + 'px';
    floating.style.top = centered.y + 'px';
    const rr2 = rect(reference);
    const fr2 = rect(floating);
    expect((fr2.left + fr2.right) / 2 - (rr2.left + rr2.right) / 2).toBeCloseTo(
      0,
      1,
    );
    expect(fr2.top - rr2.bottom).toBeCloseTo(0, 1);
  } finally {
    wrap.remove();
  }
});

test('keeps absolute anchoring when an ancestor supplies the same CSS zoom', async () => {
  const wrap = document.createElement('div');
  wrap.style.position = 'relative';
  wrap.style.margin = '40px';
  wrap.style.height = '400px';
  wrap.style.zoom = '1.5';

  const reference = document.createElement('div');
  reference.style.position = 'absolute';
  reference.style.left = '200px';
  reference.style.top = '200px';
  reference.style.width = '80px';
  reference.style.height = '30px';

  const floating = document.createElement('div');
  floating.style.position = 'absolute';
  floating.style.width = '60px';
  floating.style.height = '20px';

  wrap.append(reference, floating);
  document.body.append(wrap);

  try {
    const {x, y} = await computePosition(reference, floating, {
      placement: 'bottom-start',
      strategy: 'absolute',
    });
    floating.style.left = x + 'px';
    floating.style.top = y + 'px';

    const rr = rect(reference);
    const fr = rect(floating);
    expect(fr.left - rr.left).toBeCloseTo(0, 1);
    expect(fr.top - rr.bottom).toBeCloseTo(0, 1);
  } finally {
    wrap.remove();
  }
});

// Middleware read the offset-parent-relative rects back in viewport
// coordinates, so they must undo the floating element's relative zoom too.
// These need real layout and CSS zoom, so they only run in the browser.
const inBrowser = typeof IntersectionObserver === 'function';

// `hide()` must not report a visible, scrolled reference as hidden.
for (const zoom of [0.5, 1.5, 2]) {
  test.runIf(inBrowser)(
    `keeps a visible scrolled reference visible to hide() with zoom ${zoom} on the floating element`,
    async () => {
      const scroller = document.createElement('div');
      scroller.style.position = 'relative';
      scroller.style.overflow = 'auto';
      scroller.style.width = '300px';
      scroller.style.height = '200px';
      scroller.style.margin = '20px';

      const reference = document.createElement('div');
      reference.style.position = 'absolute';
      reference.style.top = '150px';
      reference.style.left = '20px';
      reference.style.width = '60px';
      reference.style.height = '30px';

      const spacer = document.createElement('div');
      spacer.style.height = '800px';

      const floating = document.createElement('div');
      floating.style.position = 'absolute';
      floating.style.width = '60px';
      floating.style.height = '20px';
      floating.style.zoom = `${zoom}`;

      scroller.append(reference, spacer, floating);
      document.body.append(scroller);
      scroller.scrollTop = 120;

      try {
        const visible = await computePosition(reference, floating, {
          placement: 'bottom-start',
          strategy: 'absolute',
          middleware: [hide()],
        });
        floating.style.left = `${visible.x}px`;
        floating.style.top = `${visible.y}px`;

        const sr = rect(scroller);
        const rr = rect(reference);
        // The reference spans 30px..60px of the 200px-tall scroller.
        expect(rr.top - sr.top - scroller.clientTop).toBeCloseTo(30, 0);
        expect(visible.middlewareData.hide?.referenceHidden).toBe(false);

        // Once the reference is scrolled out of the scroller, it is hidden.
        scroller.scrollTop = 0;
        reference.style.top = '450px';
        scroller.scrollTop = 120;
        const hidden = await computePosition(reference, floating, {
          placement: 'bottom-start',
          strategy: 'absolute',
          middleware: [hide()],
        });
        expect(hidden.middlewareData.hide?.referenceHidden).toBe(true);
      } finally {
        scroller.remove();
      }
    },
  );
}

// `shift()` must keep the rendered right edge of the zoomed popup inside the
// viewport, moving it by the overflow expressed in the popup's zoom space.
for (const zoom of [0.5, 1.5, 2]) {
  test.runIf(inBrowser)(
    `keeps the rendered right edge inside the viewport after shift() with zoom ${zoom} on the floating element`,
    async () => {
      const {page} = await import('vitest/browser');
      await page.viewport(1000, 700);

      const wrap = document.createElement('div');
      wrap.style.position = 'relative';
      wrap.style.height = '300px';

      const reference = document.createElement('div');
      reference.style.position = 'absolute';
      reference.style.left = '900px';
      reference.style.top = '50px';
      reference.style.width = '60px';
      reference.style.height = '30px';

      const floating = document.createElement('div');
      floating.style.position = 'absolute';
      floating.style.width = '120px';
      floating.style.height = '40px';
      floating.style.zoom = `${zoom}`;

      wrap.append(reference, floating);
      document.body.append(wrap);

      try {
        const {x, y} = await computePosition(reference, floating, {
          placement: 'bottom-start',
          strategy: 'absolute',
          middleware: [shift()],
        });
        floating.style.left = `${x}px`;
        floating.style.top = `${y}px`;

        const rr = rect(reference);
        const fr = rect(floating);
        const viewportRight = document.documentElement.clientWidth;
        expect(fr.top - rr.bottom).toBeCloseTo(0, 1);
        expect(fr.right).toBeLessThanOrEqual(viewportRight + 0.5);
        if (120 * zoom > viewportRight - rr.left) {
          // Overflowing popups are pushed flush against the right edge.
          expect(fr.right).toBeCloseTo(viewportRight, 0);
        } else {
          // Popups that fit stay aligned with the reference.
          expect(fr.left - rr.left).toBeCloseTo(0, 1);
        }
      } finally {
        wrap.remove();
      }
    },
  );
}
