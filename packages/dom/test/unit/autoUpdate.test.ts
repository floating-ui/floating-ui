import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';

import {autoUpdate} from '../../src/autoUpdate';
import {arrow, computePosition, flip, size, type Middleware} from '../../src';

// `autoUpdate` depends on real `IntersectionObserver`/`ResizeObserver` and
// layout, so these assertions only run in the browser test environment
// (`pnpm test:browser`). Under jsdom they are skipped rather than mocked.
const inBrowser = typeof IntersectionObserver === 'function';

let reference: HTMLElement;
let floating: HTMLElement;

beforeEach(() => {
  reference = document.createElement('div');
  floating = document.createElement('div');
  // Real, non-empty layout so `observeMove` builds its observer instead of
  // bailing on a zero-sized element.
  reference.style.cssText = 'width: 100px; height: 100px;';
  floating.style.cssText = 'width: 50px; height: 50px;';
  document.body.append(reference, floating);
});

afterEach(() => {
  reference.remove();
  floating.remove();
});

test('cleans up when animation frames and observers are unavailable', () => {
  vi.stubGlobal('cancelAnimationFrame', undefined);
  const update = vi.fn();

  try {
    const cleanup = autoUpdate(reference, floating, update, {
      elementResize: false,
      layoutShift: false,
    });

    expect(update).toHaveBeenCalledTimes(1);
    expect(cleanup).not.toThrow();
  } finally {
    vi.unstubAllGlobals();
  }
});

test('stops measuring when the animation-frame update removes the floating element', () => {
  vi.useFakeTimers({toFake: ['requestAnimationFrame', 'cancelAnimationFrame']});
  const getRect = vi
    .spyOn(reference, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(0, 0, 100, 100));
  const update = vi.fn();
  let cleanup: (() => void) | undefined;

  try {
    cleanup = autoUpdate(reference, floating, update, {
      animationFrame: true,
      ancestorScroll: false,
      ancestorResize: false,
      elementResize: false,
      layoutShift: false,
    });
    update.mockImplementation(() => {
      floating.remove();
      cleanup?.();
    });

    getRect.mockReturnValue(new DOMRect(10, 0, 100, 100));
    vi.advanceTimersToNextFrame();
    expect(update).toHaveBeenCalledTimes(2);
    expect(floating.isConnected).toBe(false);

    getRect.mockClear();
    vi.advanceTimersToNextFrame();
    expect(getRect).not.toHaveBeenCalled();
  } finally {
    cleanup?.();
    getRect.mockRestore();
    vi.useRealTimers();
  }
});

test('tolerates ResizeObserver mocks whose entries lack `contentRect`', () => {
  // Shaped like the mock in Radix's test setup: it calls back synchronously
  // on `observe` with an entry that has neither `target` nor `contentRect`.
  class MockResizeObserver {
    constructor(private callback: ResizeObserverCallback) {}
    observe() {
      this.callback(
        [{borderBoxSize: [{inlineSize: 0, blockSize: 0}]}] as any,
        this as any,
      );
    }
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('ResizeObserver', MockResizeObserver);
  const update = vi.fn();

  try {
    const cleanup = autoUpdate(reference, floating, update, {
      layoutShift: false,
    });

    // The setup update plus one coalesced resize batch; the two box observers
    // and per-element observations are folded together by the batch lock.
    expect(update).toHaveBeenCalledTimes(2);
    cleanup();
  } finally {
    vi.unstubAllGlobals();
  }
});

test.runIf(inBrowser)(
  'runs the update callback once per window resize with default options',
  () => {
    const update = vi.fn();
    const cleanup = autoUpdate(reference, floating, update);
    // Ignore the immediate update performed on setup. The assertion runs
    // synchronously, before any async `IntersectionObserver` callback, so it
    // observes only the synchronous resize listeners.
    update.mockClear();

    window.dispatchEvent(new Event('resize'));

    // The window is a resize ancestor, so its listener runs the update. The
    // `layoutShift` observer also listens for resize but must only rebuild its
    // observer, not fire a second, redundant update.
    expect(update).toHaveBeenCalledTimes(1);

    cleanup();
  },
);

test.runIf(inBrowser)(
  'runs the update callback once per window resize when ancestorResize is disabled',
  () => {
    const update = vi.fn();
    const cleanup = autoUpdate(reference, floating, update, {
      ancestorResize: false,
    });
    update.mockClear();

    window.dispatchEvent(new Event('resize'));

    // No ancestor resize listener is registered, so the `layoutShift`
    // observer's resize handler is the sole update.
    expect(update).toHaveBeenCalledTimes(1);

    cleanup();
  },
);

describe.runIf(inBrowser)('elementResize', () => {
  const loopErrors: string[] = [];

  function onError(event: ErrorEvent) {
    if (event.message.includes('ResizeObserver loop')) {
      loopErrors.push(event.message);
      // Keep the test runner from reporting it as an unhandled error; the
      // assertions below check it instead.
      event.preventDefault();
    }
  }

  function nextFrames(count: number) {
    return new Promise<void>((resolve) => {
      function tick(remaining: number) {
        if (remaining === 0) {
          resolve();
        } else {
          requestAnimationFrame(() => tick(remaining - 1));
        }
      }
      tick(count);
    });
  }

  function computeWith(middleware: Middleware[]) {
    return vi.fn(() => {
      computePosition(reference, floating, {middleware}).then(({x, y}) => {
        Object.assign(floating.style, {left: `${x}px`, top: `${y}px`});
      });
    });
  }

  beforeEach(() => {
    loopErrors.length = 0;
    window.addEventListener('error', onError);
    floating.style.position = 'absolute';
  });

  afterEach(() => {
    window.removeEventListener('error', onError);
  });

  test('does not report a loop when an update resizes the floating element after the reference resized', async () => {
    const update = computeWith([
      size({
        apply({rects, elements}) {
          elements.floating.style.width = `${rects.reference.width}px`;
        },
      }),
    ]);
    const cleanup = autoUpdate(reference, floating, update);
    await nextFrames(3);
    expect(floating.style.width).toBe('100px');

    reference.style.width = '150px';
    await nextFrames(3);

    expect(floating.style.width).toBe('150px');
    expect(loopErrors).toEqual([]);

    cleanup();
  });

  test('does not report a loop when the floating element flips after it resized', async () => {
    Object.assign(reference.style, {
      position: 'absolute',
      top: `${window.innerHeight - 200}px`,
    });
    const update = computeWith([
      flip(),
      size({
        apply({placement, elements}) {
          elements.floating.style.width =
            placement === 'top' ? '120px' : '80px';
        },
      }),
    ]);
    const cleanup = autoUpdate(reference, floating, update);
    await nextFrames(3);
    expect(floating.style.width).toBe('80px');

    // Taller than the space below the reference, so it flips to the top,
    // where `size` applies a different width.
    floating.style.height = '150px';
    await nextFrames(3);

    expect(floating.style.width).toBe('120px');
    expect(loopErrors).toEqual([]);

    cleanup();
  });

  test('updates once more after the reference resized, even if the floating element kept its size', async () => {
    Object.assign(reference.style, {
      position: 'absolute',
      top: '200px',
      height: '20px',
    });
    floating.style.height = '80px';
    const update = vi.fn(() => {
      computePosition(reference, floating, {middleware: [flip()]}).then(
        ({x, y, placement}) => {
          // Changes the border box but not the observed content box.
          floating.style.paddingBottom = placement === 'top' ? '20px' : '0px';
          Object.assign(floating.style, {left: `${x}px`, top: `${y}px`});
        },
      );
    });
    const cleanup = autoUpdate(reference, floating, update, {
      layoutShift: false,
    });
    await nextFrames(3);

    // Too tall to leave room below, so it flips to the top, where the padding
    // makes the floating element taller than the update measured.
    reference.style.height = `${window.innerHeight - 220}px`;
    await nextFrames(5);

    expect(floating.getBoundingClientRect().bottom).toBe(
      reference.getBoundingClientRect().top,
    );
    expect(loopErrors).toEqual([]);

    cleanup();
  });

  test('updates when only the reference padding changes', async () => {
    const update = computeWith([
      size({
        apply({rects, elements}) {
          elements.floating.style.width = `${rects.reference.width}px`;
        },
      }),
    ]);
    const cleanup = autoUpdate(reference, floating, update, {
      ancestorScroll: false,
      ancestorResize: false,
      layoutShift: false,
    });
    await nextFrames(5);
    const before = update.mock.calls.length;
    reference.style.padding = '20px';
    await nextFrames(5);
    const rectAfter = reference.getBoundingClientRect().width;
    // The padding changed the border box from 100 to 140, so the position has
    // to be recomputed. A content-box observer sees no change here.
    expect(rectAfter).toBe(140);
    expect(update.mock.calls.length).toBeGreaterThan(before);

    cleanup();
  });

  test('updates when only the floating padding changes', async () => {
    const update = computeWith([
      size({
        apply({rects, elements}) {
          elements.floating.style.width = `${rects.reference.width}px`;
        },
      }),
    ]);
    const cleanup = autoUpdate(reference, floating, update, {
      ancestorScroll: false,
      ancestorResize: false,
      layoutShift: false,
    });
    await nextFrames(5);
    const before = update.mock.calls.length;
    floating.style.padding = '20px';
    await nextFrames(5);
    // The content box stays 100px wide; the border box grows to 140px, which is
    // what `computePosition` measures. Only a border-box reading sees the change.
    expect(floating.getBoundingClientRect().width).toBe(140);
    expect(update.mock.calls.length).toBeGreaterThan(before);

    cleanup();
  });

  test('updates when a fixed border-box reference gains a border without resizing', async () => {
    // atomiks (#3554 review): a `border-box` reference with a fixed size keeps
    // its outer rect when a border is added, but the popup's coordinate origin
    // (the padding box) moves by the border width. A border-box-only observer
    // sees no resize and leaves the popup offset by that border.
    Object.assign(reference.style, {
      position: 'relative',
      boxSizing: 'border-box',
      width: '160px',
      height: '160px',
      left: '80px',
      top: '80px',
    });
    // The popup is inside the reference, so the reference's padding box is its
    // containing block and the border inset shifts its origin.
    reference.appendChild(floating);
    floating.style.width = '40px';
    floating.style.height = '24px';

    const update = computeWith([]);
    const cleanup = autoUpdate(reference, floating, update, {
      ancestorScroll: false,
      ancestorResize: false,
      layoutShift: false,
    });
    await nextFrames(6);

    const before = floating.getBoundingClientRect();
    const callsBefore = update.mock.calls.length;

    reference.style.border = '2px solid red';
    await nextFrames(8);

    expect(update.mock.calls.length).toBeGreaterThan(callsBefore);
    const after = floating.getBoundingClientRect();
    // The reference's outer box is unchanged, so the popup must not move.
    expect(Math.abs(after.left - before.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(1);

    cleanup();
  });

  test('re-centers the arrow when a fixed border-box floating gains a border', async () => {
    // atomiks (#3554 review): adding an 8px border to a fixed-size border-box
    // popup changes its `clientWidth`; without a content-box update the arrow
    // keeps its stale offset and sits 8px off center.
    Object.assign(reference.style, {
      position: 'absolute',
      left: '200px',
      top: '200px',
      width: '120px',
      height: '40px',
    });
    Object.assign(floating.style, {
      boxSizing: 'border-box',
      width: '200px',
      height: '80px',
    });
    const arrowEl = document.createElement('div');
    arrowEl.style.cssText = 'width: 12px; height: 12px; position: absolute;';
    floating.appendChild(arrowEl);

    const update = vi.fn(() => {
      computePosition(reference, floating, {
        placement: 'bottom',
        middleware: [arrow({element: arrowEl})],
      }).then(({x, y, middlewareData}) => {
        Object.assign(floating.style, {left: `${x}px`, top: `${y}px`});
        const arrowX = middlewareData.arrow?.x;
        if (arrowX != null) {
          arrowEl.style.left = `${arrowX}px`;
        }
      });
    });
    const cleanup = autoUpdate(reference, floating, update, {
      ancestorScroll: false,
      ancestorResize: false,
      layoutShift: false,
    });
    await nextFrames(6);

    const arrowCenterDelta = () => {
      const f = floating.getBoundingClientRect();
      const a = arrowEl.getBoundingClientRect();
      return Math.abs(a.left + a.width / 2 - (f.left + f.width / 2));
    };

    expect(arrowCenterDelta()).toBeLessThanOrEqual(1);

    const callsBefore = update.mock.calls.length;
    floating.style.border = '8px solid red';
    await nextFrames(8);

    expect(update.mock.calls.length).toBeGreaterThan(callsBefore);
    expect(arrowCenterDelta()).toBeLessThanOrEqual(1);

    cleanup();
  });

  test('coalesces the content and border observers into one correction per resize', async () => {
    // Both boxes change for an ordinary resize, so both observers fire. The
    // frame lock must fold them into a single update (plus the documented extra
    // pass after a reference resize); without coalescing the two observers
    // would each trigger an update.
    const update = vi.fn(() => {
      computePosition(reference, floating).then(({x, y}) => {
        Object.assign(floating.style, {left: `${x}px`, top: `${y}px`});
      });
    });
    const cleanup = autoUpdate(reference, floating, update, {
      ancestorScroll: false,
      ancestorResize: false,
      layoutShift: false,
    });
    await nextFrames(6);
    update.mockClear();

    reference.style.width = '160px';
    await nextFrames(8);

    expect(update.mock.calls.length).toBeLessThanOrEqual(2);

    cleanup();
  });

  test('keeps the reference extra pass when a locked second observer still delivers', async () => {
    // Firefox does not drop entries already queued for the second observer when
    // the first callback calls unobserve(). Model that interleaving with a
    // manual observer: the locked duplicate callback must not consume
    // `reobserveAfterReferenceResize`, or the post-reference extra pass is lost.
    const instances: ManualResizeObserver[] = [];
    class ManualResizeObserver {
      cb: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb;
        instances.push(this);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
      deliver(entries: ResizeObserverEntry[]) {
        this.cb(entries, this as unknown as ResizeObserver);
      }
    }
    vi.stubGlobal('ResizeObserver', ManualResizeObserver);

    const entry = (target: Element, size: number) =>
      ({
        target,
        contentRect: {width: size, height: size},
        borderBoxSize: [{inlineSize: size, blockSize: size}],
      }) as unknown as ResizeObserverEntry;

    try {
      const update = vi.fn();
      const cleanup = autoUpdate(reference, floating, update, {
        ancestorScroll: false,
        ancestorResize: false,
        layoutShift: false,
      });

      // Content observer wins the frame: reference change sets the extra flag.
      instances[0].deliver([entry(reference, 160)]);
      // Border observer still delivers a queued reference+floating batch (FF).
      instances[1].deliver([entry(reference, 160), entry(floating, 50)]);

      await nextFrames(3); // flush the lock reset and the reobserve rAF

      // Reobserved floating reports the same size; only the preserved flag forces
      // the extra correction.
      const beforeExtra = update.mock.calls.length;
      instances[0].deliver([entry(floating, 50)]);

      expect(update.mock.calls.length).toBeGreaterThan(beforeExtra);

      cleanup();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test('does not update while neither element resizes', async () => {
    const update = computeWith([
      size({
        apply({rects, elements}) {
          elements.floating.style.width = `${rects.reference.width}px`;
        },
      }),
    ]);
    const cleanup = autoUpdate(reference, floating, update, {
      ancestorScroll: false,
      ancestorResize: false,
      layoutShift: false,
    });
    await nextFrames(5);
    update.mockClear();

    await nextFrames(10);

    expect(update).not.toHaveBeenCalled();

    cleanup();
  });
});
