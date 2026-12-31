import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';

import {autoUpdate} from '../../src/autoUpdate';
import {
  computePosition,
  flip,
  size,
  type Middleware,
  type ReferenceElement,
  type Strategy,
} from '../../src';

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

    // The setup update plus one per observed element.
    expect(update).toHaveBeenCalledTimes(3);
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

  test('does not flip repeatedly when only one placement has padding', async () => {
    Object.assign(reference.style, {
      position: 'absolute',
      top: `${window.innerHeight - 120}px`,
      height: '20px',
    });
    floating.style.height = '40px';
    const update = vi.fn(() => {
      computePosition(reference, floating, {middleware: [flip()]}).then(
        ({x, y, placement}) => {
          // Only fits below without the padding that is applied there.
          floating.style.paddingBottom =
            placement === 'bottom' ? '20px' : '0px';
          Object.assign(floating.style, {left: `${x}px`, top: `${y}px`});
        },
      );
    });
    const cleanup = autoUpdate(reference, floating, update);
    await nextFrames(10);
    update.mockClear();

    floating.style.height = '90px';
    await nextFrames(20);
    expect(update.mock.calls.length).toBeLessThan(4);

    cleanup();
  });

  test('updates when the floating element resizes by a fraction of a pixel', async () => {
    const update = vi.fn();
    const cleanup = autoUpdate(reference, floating, update);
    await nextFrames(5);
    update.mockClear();

    floating.style.height = '50.375px';
    await nextFrames(5);
    expect(update).toHaveBeenCalledTimes(1);

    cleanup();
  });

  test('updates when a border shrinks the content of a `border-box` floating element', async () => {
    floating.style.boxSizing = 'border-box';
    const update = vi.fn();
    const cleanup = autoUpdate(reference, floating, update);
    await nextFrames(5);
    update.mockClear();

    floating.style.border = '8px solid';
    await nextFrames(5);
    expect(update).toHaveBeenCalledTimes(1);

    cleanup();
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

async function frames(count: number) {
  for (let i = 0; i < count; i++) {
    await new Promise(requestAnimationFrame);
  }
}

describe.runIf(inBrowser)('layoutShift after the reference resizes', () => {
  let spacer: HTMLElement;

  beforeEach(() => {
    spacer = document.createElement('div');
    spacer.style.height = '20px';
    reference.before(spacer);
  });

  afterEach(() => {
    spacer.remove();
  });

  async function setup(initialStyle: string) {
    reference.style.cssText = initialStyle;
    const update = vi.fn();
    const cleanup = autoUpdate(reference, floating, update);
    await frames(10);
    update.mockClear();
    return {update, cleanup};
  }

  const shown = 'width: 100px; height: 100px;';

  describe.each([
    ['zero height', 'width: 100px; height: 0;'],
    ['display: none', `${shown} display: none;`],
  ])('%s', (_name, empty) => {
    test('updates when the reference moves after it gets a size', async () => {
      const {update, cleanup} = await setup(empty);

      reference.style.cssText = shown;
      await frames(10);
      // The resize, and the extra pass that follows it.
      expect(update).toHaveBeenCalledTimes(2);
      update.mockClear();

      spacer.style.height = '70px';
      await vi.waitFor(() => expect(update).toHaveBeenCalled());

      cleanup();
    });

    test('updates when the reference moves after it is emptied and shown smaller', async () => {
      const {update, cleanup} = await setup(shown);

      reference.style.cssText = empty;
      await frames(10);
      reference.style.cssText = 'width: 100px; height: 20px;';
      await frames(10);
      update.mockClear();

      // Stays inside the area the reference had initially.
      spacer.style.height = '30px';
      await vi.waitFor(() => expect(update).toHaveBeenCalled());

      cleanup();
    });

    test('does not update after cleanup is called by the update for the new size', async () => {
      const {update, cleanup} = await setup(empty);
      update.mockImplementation(cleanup);

      reference.style.cssText = shown;
      await frames(10);
      expect(update).toHaveBeenCalledTimes(1);

      spacer.style.height = '70px';
      await frames(10);
      expect(update).toHaveBeenCalledTimes(1);
    });
  });

  test('updates when the reference is emptied and then gets a size from padding', async () => {
    const {update, cleanup} = await setup('width: 100px; height: 40px;');

    reference.style.height = '0';
    await frames(10);
    update.mockClear();

    // Doesn't resize the content box.
    reference.style.paddingBlock = '30px';
    await vi.waitFor(() => expect(update).toHaveBeenCalled());
    await frames(10);
    update.mockClear();

    spacer.style.height = '160px';
    await vi.waitFor(() => expect(update).toHaveBeenCalled());

    cleanup();
  });

  test('updates when the reference moves inside its area before it shrunk', async () => {
    const {update, cleanup} = await setup(shown);

    reference.style.height = '50px';
    await frames(10);
    update.mockClear();

    spacer.style.height = '30px';
    await vi.waitFor(() => expect(update).toHaveBeenCalled());

    cleanup();
  });

  describe('clipped reference', () => {
    let wrapper: HTMLElement;

    beforeEach(() => {
      wrapper = document.createElement('div');
      wrapper.style.overflow = 'hidden';
      spacer.before(wrapper);
      wrapper.append(spacer, reference);
    });

    afterEach(() => {
      wrapper.remove();
    });

    test('does not run extra updates when it is partially clipped', async () => {
      wrapper.style.width = '50px';
      const {update, cleanup} = await setup(shown);

      reference.style.height = '60px';
      await frames(10);
      // The resize, and the extra pass that follows it.
      expect(update).toHaveBeenCalledTimes(2);

      cleanup();
    });

    test('updates when it is revealed in place soon after mounting', async () => {
      wrapper.style.height = '0px';
      const {update, cleanup} = await setup(shown);

      wrapper.style.height = '200px';
      await frames(10);
      expect(update).toHaveBeenCalled();

      cleanup();
    });

    test('updates when the visible part changes in the frame after a window resize', async () => {
      wrapper.style.width = '50px';
      const {update, cleanup} = await setup(shown);

      window.dispatchEvent(new Event('resize'));
      expect(update).toHaveBeenCalledTimes(1);
      requestAnimationFrame(() => {
        wrapper.style.width = '80px';
      });
      await frames(10);
      expect(update.mock.calls.length).toBeGreaterThan(1);

      cleanup();
    });

    test('updates without a delay when it is revealed after a resize', async () => {
      wrapper.style.height = '10px';
      const {update, cleanup} = await setup(shown);

      reference.style.height = '110px';
      await frames(10);
      update.mockClear();

      spacer.style.height = '0px';
      wrapper.style.height = '200px';
      // Well before the one second retry for clipped references.
      await frames(10);
      expect(update).toHaveBeenCalled();

      cleanup();
    });
  });

  test('does not update after cleanup is called by the update for a layout shift', async () => {
    const {update, cleanup} = await setup(shown);
    update.mockImplementation(cleanup);

    spacer.style.height = '70px';
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(1));

    spacer.style.height = '120px';
    await frames(10);
    expect(update).toHaveBeenCalledTimes(1);
  });
});

describe.runIf(inBrowser)('order of scroll listeners', () => {
  const options = {elementResize: false, layoutShift: false};
  const drift = (a: Element, b: Element) =>
    Math.round(
      b.getBoundingClientRect().top - a.getBoundingClientRect().bottom,
    );
  const position = (
    reference: ReferenceElement,
    floating: HTMLElement,
    strategy?: Strategy,
  ) => {
    floating.style.cssText += `position: ${strategy || 'absolute'}; top: 0;`;
    return autoUpdate(
      reference,
      floating,
      async () => {
        const {y} = await computePosition(reference, floating, {strategy});
        floating.style.top = `${y}px`;
      },
      options,
    );
  };

  let nested: HTMLElement;

  beforeEach(() => {
    nested = document.createElement('div');
    document.body.append(nested);
    document.body.style.height = '5000px';
    reference.style.marginTop = '100px';
  });

  afterEach(() => {
    nested.remove();
    document.body.style.height = '';
    window.scrollTo(0, 0);
  });

  test('updates after a listener that was added once another instance started', async () => {
    const other = document.createElement('div');
    document.body.append(other);
    nested.style.cssText = 'position: fixed; top: 0;';
    nested.append(floating);
    const onScroll = () => {
      nested.style.top = '40px';
    };

    const cleanupOther = position(reference, other);
    window.addEventListener('scroll', onScroll);
    const cleanup = position(reference, floating);
    await frames(2);

    window.scrollTo(0, 30);
    await frames(3);
    expect(drift(reference, floating)).toBe(0);

    cleanup();
    cleanupOther();
    window.removeEventListener('scroll', onScroll);
    other.remove();
  });

  test('updates after a listener that moves a virtual reference', async () => {
    let y = 100;
    const onScroll = () => {
      y = 100 - window.scrollY;
    };
    window.addEventListener('scroll', onScroll);
    const cleanup = position(
      {getBoundingClientRect: () => new DOMRect(0, y, 10, 10)},
      floating,
      'fixed',
    );
    await frames(2);

    window.scrollTo(0, 30);
    await frames(3);
    expect(floating.getBoundingClientRect().top).toBe(80);

    cleanup();
    window.removeEventListener('scroll', onScroll);
  });

  test('updates after the floating element it is anchored to has moved', async () => {
    nested.style.cssText = 'width: 50px; height: 50px;';
    const cleanup = position(reference, floating, 'fixed');
    const cleanupNested = position(floating, nested);
    await frames(2);

    window.scrollTo(0, 30);
    await frames(3);
    expect(drift(reference, floating)).toBe(0);
    expect(drift(floating, nested)).toBe(0);

    cleanupNested();
    cleanup();
  });
});

test.each([true, false])(
  'updates a virtual reference on window resize only if `ancestorResize` is `true` (%s)',
  (ancestorResize) => {
    const update = vi.fn();
    const cleanup = autoUpdate(
      {getBoundingClientRect: () => reference.getBoundingClientRect()},
      floating,
      update,
      {ancestorResize, elementResize: false},
    );
    update.mockClear();

    window.dispatchEvent(new Event('resize'));
    expect(update).toHaveBeenCalledTimes(ancestorResize ? 1 : 0);

    cleanup();
  },
);

test.runIf(inBrowser)(
  'does not update on scroll after another instance cleaned it up',
  async () => {
    document.body.style.height = '5000px';
    const options = {elementResize: false, layoutShift: false};
    const cleanups: Array<() => void> = [];
    const update = vi.fn();
    cleanups.push(
      autoUpdate(reference, floating, () => cleanups[1]?.(), options),
      autoUpdate(reference, floating, update, options),
    );
    update.mockClear();

    window.scrollTo(0, 50);
    await frames(3);
    expect(update).not.toHaveBeenCalled();

    cleanups.forEach((cleanup) => cleanup());
    window.scrollTo(0, 0);
    document.body.style.height = '';
  },
);

test.runIf(inBrowser)(
  'updates on scroll after the update of another instance throws',
  async () => {
    document.body.style.height = '5000px';
    const options = {elementResize: false, layoutShift: false};
    const error = new Error('update');
    const onError = vi.fn((event: ErrorEvent) => event.preventDefault());
    window.addEventListener('error', onError);
    let shouldThrow = false;
    const update = vi.fn();
    const cleanups = [
      autoUpdate(
        reference,
        floating,
        () => {
          if (shouldThrow) throw error;
        },
        options,
      ),
      autoUpdate(reference, floating, update, options),
    ];
    update.mockClear();
    shouldThrow = true;

    window.scrollTo(0, 50);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onError.mock.calls[0][0].error).toBe(error);
    expect(update).toHaveBeenCalledTimes(1);

    cleanups.forEach((cleanup) => cleanup());
    window.removeEventListener('error', onError);
    window.scrollTo(0, 0);
    document.body.style.height = '';
  },
);

test.each(['scroll', 'resize'])(
  'preserves a shared callback subscribed separately to %s',
  (type) => {
    const update = vi.fn();
    const subscribe = (scroll: boolean) =>
      autoUpdate(reference, floating, update, {
        ancestorScroll: scroll,
        ancestorResize: !scroll,
        elementResize: false,
        layoutShift: false,
      });
    const keep = subscribe(type === 'scroll');
    const dispose = subscribe(type !== 'scroll');
    try {
      dispose();
      update.mockClear();
      window.dispatchEvent(new Event(type));
      expect(update).toHaveBeenCalledTimes(1);
    } finally {
      keep();
    }
  },
);

describe('with a mocked IntersectionObserver', () => {
  let observers: Array<{
    threshold: number;
    report: (intersectionRatio: number) => void;
  }>;

  beforeEach(() => {
    observers = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(
          callback: (entries: Array<{intersectionRatio: number}>) => void,
          {threshold}: {threshold: number},
        ) {
          if (threshold < 0 || threshold > 1) {
            throw new RangeError('Threshold values must be between 0 and 1');
          }
          observers.push({
            threshold,
            report: (intersectionRatio) => callback([{intersectionRatio}]),
          });
        }
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(reference, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 100, 100),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // https://github.com/floating-ui/floating-ui/issues/2389
  test('keeps observing when the browser reports a ratio above 1', () => {
    const update = vi.fn();
    const cleanup = autoUpdate(reference, floating, update, {
      elementResize: false,
    });
    update.mockClear();

    observers[0].report(1.0000001);
    expect(observers.map(({threshold}) => threshold)).toEqual([1, 1]);
    expect(update).toHaveBeenCalledTimes(1);

    // The same ratio again must not observe forever.
    observers[1].report(1.0000001);
    expect(observers).toHaveLength(2);

    // A later report means the reference moved.
    observers[1].report(0.5);
    expect(update).toHaveBeenCalledTimes(2);

    cleanup();
  });

  test('does not retry after a clipped reference becomes empty', () => {
    vi.useFakeTimers();
    try {
      const update = vi.fn();
      const cleanup = autoUpdate(reference, floating, update, {
        elementResize: false,
      });
      observers[0].report(0);
      update.mockClear();

      vi.mocked(reference.getBoundingClientRect).mockReturnValue(
        new DOMRect(0, 0, 100, 0),
      );
      observers[0].report(0);
      expect(update).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(1000);
      expect(update).toHaveBeenCalledTimes(1);
      cleanup();
    } finally {
      vi.useRealTimers();
    }
  });

  test('ignores a layout shift reported after the cleanup', () => {
    const update = vi.fn();
    const cleanup = autoUpdate(reference, floating, update, {
      elementResize: false,
    });
    observers[0].report(1);
    update.mockClear();

    observers[0].report(0.5);
    expect(update).toHaveBeenCalledTimes(1);

    cleanup();
    observers[observers.length - 1].report(0.5);
    expect(update).toHaveBeenCalledTimes(1);
  });
});
