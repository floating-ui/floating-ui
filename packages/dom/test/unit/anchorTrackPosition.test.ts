import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';

import {trackPosition} from '../../src/anchor/trackPosition';
import type {ReferenceElement} from '../../src/anchor';

const inBrowser = typeof IntersectionObserver === 'function';

async function flushMicrotasks() {
  await Promise.resolve();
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

describe('trackPosition', () => {
  let anchor: HTMLElement;
  let floating: HTMLElement;
  let scroller: HTMLElement;
  let stop: (() => void) | undefined;

  beforeEach(() => {
    anchor = document.createElement('div');
    floating = document.createElement('div');
    scroller = document.createElement('div');
    anchor.style.cssText = 'width: 100px; height: 100px;';
    floating.style.cssText =
      'position: absolute; left: 0; top: 0; width: 50px; height: 50px;';
    scroller.style.cssText = 'overflow: auto; height: 100px;';
    scroller.append(anchor);
    document.body.append(scroller, floating);
  });

  afterEach(() => {
    stop?.();
    stop = undefined;
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  });

  // Observers also report once when they start.
  async function track(
    trackAnchor = true,
    reference: ReferenceElement = anchor,
  ) {
    const update = vi.fn();
    stop = trackPosition(reference, floating, update, {trackAnchor});
    if (inBrowser) {
      await nextFrames(3);
    }
    await flushMicrotasks();
    update.mockClear();
    return update;
  }

  test.each(['anchor', 'floating', 'both'])(
    'ignores a form control named parentNode (%s inside)',
    async (inside) => {
      scroller.innerHTML = '<form><input name="parentNode"></form>';
      const form = scroller.firstElementChild!;
      scroller.append(anchor);
      if (inside !== 'floating') form.append(anchor);
      if (inside !== 'anchor') form.append(floating);

      const update = await track();
      form.dispatchEvent(new Event('scroll'));
      await flushMicrotasks();
      expect(update).toHaveBeenCalledTimes(1);
    },
  );

  test('updates once for everything that changes in a task', async () => {
    const update = await track();

    window.dispatchEvent(new Event('resize'));
    scroller.dispatchEvent(new Event('scroll'));
    scroller.dispatchEvent(new Event('scroll'));
    await flushMicrotasks();

    expect(update).toHaveBeenCalledTimes(1);
  });

  test('ignores scrolls in containers that hold neither element', async () => {
    const other = document.createElement('div');
    document.body.append(other);
    const update = await track();

    other.dispatchEvent(new Event('scroll'));
    await flushMicrotasks();
    expect(update).not.toHaveBeenCalled();

    scroller.dispatchEvent(new Event('scroll'));
    await flushMicrotasks();
    expect(update).toHaveBeenCalledTimes(1);
  });

  test('follows a virtual anchor that its context element scrolls', async () => {
    const update = await track(true, {
      contextElement: scroller,
      getBoundingClientRect: () => anchor.getBoundingClientRect(),
    });

    scroller.dispatchEvent(new Event('scroll'));
    await flushMicrotasks();
    expect(update).toHaveBeenCalledTimes(1);
  });

  test('ignores an anchor that scrolls its own content', async () => {
    const update = await track();

    anchor.dispatchEvent(new Event('scroll'));
    await flushMicrotasks();
    expect(update).not.toHaveBeenCalled();
  });

  test('only tracks the window when the anchor is not tracked', async () => {
    const update = await track(false);

    scroller.dispatchEvent(new Event('scroll'));
    await flushMicrotasks();
    expect(update).not.toHaveBeenCalled();

    window.dispatchEvent(new Event('resize'));
    await flushMicrotasks();
    expect(update).toHaveBeenCalledTimes(1);
  });

  test('updates on scrolls inside a shadow root and around its host', async () => {
    const shadowScroller = document.createElement('div');
    const host = document.createElement('div');
    host.attachShadow({mode: 'open'}).append(shadowScroller);
    shadowScroller.append(anchor);
    scroller.append(host);
    const update = await track();

    shadowScroller.dispatchEvent(new Event('scroll'));
    await flushMicrotasks();
    expect(update).toHaveBeenCalledTimes(1);

    scroller.dispatchEvent(new Event('scroll'));
    await flushMicrotasks();
    expect(update).toHaveBeenCalledTimes(2);
  });

  test('drops a pending update when it stops', async () => {
    const update = await track();

    scroller.dispatchEvent(new Event('scroll'));
    stop!();
    scroller.dispatchEvent(new Event('scroll'));
    await flushMicrotasks();

    expect(update).not.toHaveBeenCalled();
  });

  describe.runIf(inBrowser)('observers', () => {
    const loopErrors: string[] = [];

    function handleError(event: ErrorEvent) {
      if (event.message.includes('ResizeObserver loop')) {
        loopErrors.push(event.message);
        event.preventDefault();
      }
    }

    beforeEach(() => {
      loopErrors.length = 0;
      window.addEventListener('error', handleError);
    });

    afterEach(() => {
      window.removeEventListener('error', handleError);
    });

    test('updates when the anchor moves without a scroll or resize', async () => {
      const update = await track();

      scroller.style.marginTop = '30px';
      await nextFrames(5);

      expect(update).toHaveBeenCalled();
    });

    test('updates on scrolls around an iframe that holds the anchor', async () => {
      const iframe = document.createElement('iframe');
      scroller.append(iframe);
      iframe.contentDocument!.body.append(anchor);
      const update = await track();

      scroller.dispatchEvent(new Event('scroll'));
      await flushMicrotasks();

      expect(update).toHaveBeenCalledTimes(1);
    });

    test.each(['anchor', 'floating'] as const)(
      'updates when the %s resizes',
      async (name) => {
        // The move observer would also catch the anchor.
        vi.stubGlobal('IntersectionObserver', undefined);
        const update = await track();

        (name === 'anchor' ? anchor : floating).style.width = '80px';
        await nextFrames(3);

        expect(update).toHaveBeenCalled();
      },
    );

    test('updates when the floating of a virtual anchor resizes', async () => {
      const update = await track(true, {
        getBoundingClientRect: () => new DOMRect(5, 5, 0, 0),
      });

      floating.style.width = '80px';
      await nextFrames(3);

      expect(update).toHaveBeenCalled();
    });

    test('does not report a loop when the floating follows the size of the anchor', async () => {
      const update = await track();
      update.mockImplementation(() => {
        floating.style.width = `${anchor.offsetWidth}px`;
      });

      anchor.style.width = '150px';
      await nextFrames(3);

      expect(floating.offsetWidth).toBe(150);
      expect(loopErrors).toEqual([]);
    });

    test('does not update while nothing changes', async () => {
      const update = await track();

      await nextFrames(10);

      expect(update).not.toHaveBeenCalled();
    });
  });
});
