import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';

import {anchor} from '../../src/anchor';
import type {AnchorOptions, AnchorReturn} from '../../src/anchor';

const inBrowser = typeof IntersectionObserver === 'function';

let reference: HTMLElement;
let floating: HTMLElement;
let stop: (() => void) | undefined;
let update: AnchorReturn['update'];
let setOptions: AnchorReturn['setOptions'];

beforeEach(() => {
  reference = document.createElement('button');
  floating = document.createElement('div');
  reference.style.cssText =
    'position: absolute; left: 200px; top: 100px; width: 100px; height: 20px; padding: 0; border: 0;';
  floating.style.cssText = 'width: 60px; height: 40px;';
  document.body.append(reference, floating);
});

afterEach(() => {
  stop?.();
  stop = undefined;
  document.body.replaceChildren();
  document.body.removeAttribute('style');
  window.scrollTo?.(0, 0);
  vi.restoreAllMocks();
});

async function nextFrames(count = 5) {
  for (let i = 0; i < count; i++) {
    await new Promise(requestAnimationFrame);
  }
}

function start(options?: AnchorOptions) {
  ({update, setOptions, stop} = anchor(reference, floating, options));
}

test('positions before it returns', () => {
  const onPosition = vi.fn();
  start({onPosition});

  expect(onPosition).toHaveBeenCalledTimes(1);
  expect(onPosition.mock.calls[0][0]).toMatchObject({
    side: 'bottom',
    align: 'center',
  });
  expect(floating.style.position).toBe('absolute');
});

test('stops updating when it is stopped', async () => {
  const onPosition = vi.fn();
  start({onPosition});
  window.dispatchEvent(new Event('resize'));
  stop!();
  await Promise.resolve();
  window.dispatchEvent(new Event('resize'));
  await Promise.resolve();

  expect(onPosition).toHaveBeenCalledTimes(1);
});

test('stops updating by hand too', () => {
  const onPosition = vi.fn();
  start({onPosition});
  update();
  expect(onPosition).toHaveBeenCalledTimes(2);
  stop!();
  update();
  setOptions({onPosition});
  expect(onPosition).toHaveBeenCalledTimes(2);
});

test('applyPosition replaces the styles and attributes', () => {
  const applyPosition = vi.fn();
  const onPosition = vi.fn();
  const arrow = document.createElement('div');
  floating.append(arrow);
  floating.style.margin = '3px';
  start({applyPosition, onPosition, arrow});

  expect(applyPosition).toHaveBeenCalledTimes(1);
  expect(applyPosition.mock.calls[0]).toEqual(onPosition.mock.calls[0]);
  expect(applyPosition.mock.invocationCallOrder[0]).toBeLessThan(
    onPosition.mock.invocationCallOrder[0],
  );
  expect(floating.style.position).toBe('absolute');
  expect(floating.style.margin).toBe('3px');
  expect(floating.style.translate || '').toBe('');
  expect(floating.style.left).toBe('');
  expect(floating.hasAttribute('data-side')).toBe(false);
  expect(arrow.style.left).toBe('');
});

test('update can be an event listener', () => {
  const onPosition = vi.fn();
  start({onPosition, align: 'end'});
  floating.addEventListener('pointermove', update);
  floating.dispatchEvent(new Event('pointermove'));
  expect(onPosition).toHaveBeenCalledTimes(2);
  expect(onPosition.mock.calls[1][0].align).toBe('end');
});

describe.runIf(inBrowser)('layout', () => {
  function getRects() {
    return [reference, floating].map((el) => el.getBoundingClientRect());
  }

  test('places the floating element below its anchor by default', () => {
    start();

    const [a, f] = getRects();
    expect(f.top).toBe(a.bottom);
    expect(f.left).toBe(a.left + 20);
    expect(floating.dataset.side).toBe('bottom');
    expect(floating.dataset.align).toBe('center');
    expect(floating.hasAttribute('data-anchor-hidden')).toBe(false);
  });

  test('leaves the transform of the floating element alone', () => {
    floating.style.transform = 'translateX(7px)';
    start();

    const [a, f] = getRects();
    expect(f.left).toBe(a.left + 27);
  });

  test('overrides the placement of a popover', () => {
    floating.popover = 'manual';
    floating.style.border = '0';
    floating.style.padding = '0';
    floating.showPopover();
    start({side: 'right', sideOffset: 8});

    const [a, f] = getRects();
    expect(f.left).toBe(a.right + 8);
    expect(f.top).toBe(a.top - 10);
  });

  test('limits the first position to the available size', () => {
    floating.style.cssText =
      'width: 60px; height: 5000px; max-height: var(--available-height);';
    start({side: 'bottom', collisionAvoidance: {side: 'none'}});

    expect(floating.getBoundingClientRect().bottom).toBe(
      window.innerHeight - 5,
    );
  });

  test('update() follows a virtual anchor', () => {
    let x = 200;
    const virtual = {getBoundingClientRect: () => new DOMRect(x, 100, 0, 0)};
    ({update, stop} = anchor(virtual, floating, {align: 'start'}));
    x = 250;
    update();
    expect(floating.getBoundingClientRect()).toMatchObject({x: 250, y: 100});
  });

  test('setOptions() replaces the options, and tracking keeps them', async () => {
    const add = vi.spyOn(EventTarget.prototype, 'addEventListener');
    start({sideOffset: 8, align: 'start'});
    await nextFrames();
    add.mockClear();

    setOptions({side: 'right', positionMethod: 'fixed'});
    expect(floating.getBoundingClientRect()).toMatchObject({x: 300, y: 90});
    expect(floating.style.position).toBe('fixed');

    reference.style.width = '120px';
    await nextFrames();
    expect(floating.getBoundingClientRect()).toMatchObject({x: 320, y: 90});
    // Moving restarts an observer, but no listeners.
    expect(add).not.toHaveBeenCalled();
  });

  test('switches between custom and default placement without doubling the offset', () => {
    const arrow = document.createElement('div');
    floating.append(arrow);
    const options: AnchorOptions = {
      arrow,
      applyPosition({x, y}) {
        floating.style.left = `${x}px`;
        floating.style.top = `${y}px`;
      },
    };
    start(options);
    expect(floating.getBoundingClientRect()).toMatchObject({x: 220, y: 120});

    setOptions({arrow});
    expect(floating.dataset.side).toBe('bottom');
    expect(arrow.style.left).not.toBe('');
    expect(floating.getBoundingClientRect()).toMatchObject({x: 220, y: 120});

    setOptions(options);
    expect(floating.dataset.side).toBeUndefined();
    expect(arrow.style.left).toBe('');
    expect(floating.getBoundingClientRect()).toMatchObject({x: 220, y: 120});
  });

  test('retries placements after the anchor width changes the popup size', () => {
    reference.style.cssText =
      'position: absolute; left: 75px; top: 185px; width: 175px; height: 30px';
    floating.style.cssText =
      'width: max-content; min-width: var(--anchor-width); max-width: var(--available-width); max-height: var(--available-height); overflow: auto';
    floating.innerHTML = '<div style="width: 90px; height: 170px"></div>';
    start({
      side: 'left',
      align: 'start',
      collisionBoundary: new DOMRect(0, 0, 400, 300),
      collisionAvoidance: {fallbackAxisSide: 'end'},
      trackAnchor: false,
    });

    expect(floating.dataset.side).toBe('top');
    expect(floating.getBoundingClientRect()).toMatchObject({x: 75, y: 15});
  });

  test('a sticky popup keeps the same side after sizing to the boundary', () => {
    reference.style.cssText =
      'position: absolute; left: 130px; top: 150px; width: 80px; height: 30px';
    floating.style.cssText =
      'width: 90px; height: 400px; max-height: var(--available-height)';
    start({
      sticky: true,
      collisionBoundary: new DOMRect(0, 0, 400, 300),
      collisionAvoidance: {fallbackAxisSide: 'end'},
    });
    expect(floating.dataset.side).toBe('right');
    update();
    expect(floating.dataset.side).toBe('right');
  });

  test('sticky keeps the popup in view with alignment shifts disabled', () => {
    reference.style.top = '-200px';
    start({sticky: true, collisionAvoidance: {align: 'none'}});
    expect(floating.getBoundingClientRect().y).toBe(5);
  });

  test('sizes around the center when only the side can shift', () => {
    reference.style.left = '10px';
    reference.style.width = '80px';
    floating.style.cssText = 'width: 200px; max-width: var(--available-width)';
    start({collisionAvoidance: {align: 'none', side: 'shift'}});
    expect(floating.getBoundingClientRect()).toMatchObject({x: 5, width: 90});
  });

  test('keepPlacement drops a flip when the collision policy changes', () => {
    const options: AnchorOptions = {
      keepPlacement: true,
      collisionBoundary: new DOMRect(0, 0, 310, 150),
    };
    start(options);
    expect(floating.dataset.side).toBe('top');
    reference.style.top = '10px';
    setOptions({...options, collisionAvoidance: {side: 'none'}});
    expect(floating.dataset.side).toBe('bottom');
  });

  test('keepPlacement keeps the placement it flipped to while it fits', () => {
    const onPosition = vi.fn();
    const getPlacement = () => {
      const {side, align} = onPosition.mock.lastCall![0];
      return `${side}-${align}`;
    };
    const options: AnchorOptions = {
      onPosition,
      align: 'start',
      keepPlacement: true,
      collisionBoundary: {x: 0, y: 0, width: 310, height: 200},
      collisionPadding: 0,
    };
    // Only fits above, and aligned to the end.
    floating.style.width = '150px';
    floating.style.height = '90px';
    start(options);
    expect(getPlacement()).toBe('top-end');

    floating.style.width = '20px';
    floating.style.height = '20px';
    update();
    expect(getPlacement()).toBe('top-end');

    // No longer fits above.
    reference.style.top = '10px';
    update();
    expect(getPlacement()).toBe('bottom-end');

    // A new request starts over.
    reference.style.top = '100px';
    setOptions({...options, align: 'center'});
    expect(getPlacement()).toBe('bottom-center');

    floating.style.height = '90px';
    update();
    expect(getPlacement()).toBe('top-center');
    floating.style.height = '20px';
    setOptions({...options, align: 'center', keepPlacement: false});
    expect(getPlacement()).toBe('bottom-center');
  });

  test('starting again ignores the space it had before', () => {
    floating.style.cssText =
      'width: 60px; overflow: auto; max-height: var(--available-height);';
    floating.innerHTML = '<div style="height: 200px"></div>';
    const options: AnchorOptions = {
      collisionBoundary: new DOMRect(0, 0, 500, 500),
      collisionPadding: 0,
    };
    reference.style.top = '450px';
    start({...options, collisionAvoidance: {side: 'none'}});
    expect(floating.offsetHeight).toBe(30);
    stop!();

    // At 30px it would fit in the 40px below.
    reference.style.top = '440px';
    start(options);
    expect(floating.dataset.side).toBe('top');
    expect(floating.offsetHeight).toBe(200);
  });

  describe('setOptions() on a popup limited by the available height', () => {
    const boundary = {
      collisionBoundary: new DOMRect(0, 0, 500, 500),
      collisionPadding: 0,
    };

    beforeEach(() => {
      floating.style.cssText =
        'width: 60px; overflow: auto; max-height: var(--available-height);';
      floating.innerHTML = '<div style="height: 200px"></div>';
      reference.style.top = '440px';
    });

    test('is at its final position by the first paint', async () => {
      start({
        ...boundary,
        collisionAvoidance: {side: 'none'},
        sideOffset: 10,
      });
      await nextFrames();
      expect(floating.offsetHeight).toBe(30);

      // At 30px it fits below, where it could only grow to 40px.
      await new Promise((resolve) => setTimeout(resolve));
      setOptions(boundary);
      await nextFrames(1);
      // A task after the frame's callbacks runs once it has painted.
      await new Promise((resolve) => {
        const {port1, port2} = new MessageChannel();
        port1.onmessage = resolve;
        port2.postMessage(null);
      });
      expect(floating.dataset.side).toBe('top');
      expect(floating.getBoundingClientRect()).toMatchObject({
        top: 240,
        height: 200,
      });
    });

    test('keeps the scroll position', async () => {
      const options: AnchorOptions = {
        ...boundary,
        collisionAvoidance: {side: 'none'},
      };
      start(options);
      await nextFrames();
      floating.scrollTop = 60;

      setOptions({...options, sideOffset: () => 0});
      expect(floating.scrollTop).toBe(60);
      await nextFrames();
      expect(floating.scrollTop).toBe(60);
    });
  });

  test("an arrow in the flow doesn't add to the size", () => {
    const arrow = document.createElement('div');
    arrow.style.cssText = 'width: 10px; height: 10px;';
    floating.style.height = 'auto';
    floating.append(arrow);
    start({arrow, side: 'top'});
    expect(floating.getBoundingClientRect().bottom).toBe(100);
    expect(floating.style.translate).toBe('220px 100px');
  });

  test('positions the arrow, and clears the other axis when the side changes', async () => {
    const arrow = document.createElement('div');
    arrow.style.cssText = 'width: 10px; height: 10px;';
    floating.append(arrow);
    start({
      arrow,
      side: 'top',
      collisionAvoidance: {fallbackAxisSide: 'end'},
    });
    expect([arrow.style.left, arrow.style.top]).toEqual(['25px', '']);

    // Too close to the top and bottom, so it moves to the side.
    floating.style.height = `${window.innerHeight - 40}px`;
    await nextFrames();
    expect(floating.dataset.side).toBe('right');
    expect(arrow.style.left).toBe('');
    expect(parseFloat(arrow.style.top)).toBeGreaterThan(0);
  });

  test('follows the anchor', async () => {
    start();
    reference.style.top = '150px';
    await vi.waitFor(() => {
      const [a, f] = getRects();
      expect(f.top).toBe(a.bottom);
    });
    expect(getRects()[0].top).toBe(150);
  });

  test('trackAnchor can be turned off and on again', async () => {
    start({trackAnchor: false});
    await nextFrames();
    const {top} = getRects()[1];
    reference.style.top = '150px';
    await nextFrames();
    expect(getRects()[1].top).toBe(top);

    window.dispatchEvent(new Event('resize'));
    await Promise.resolve();
    expect(getRects()[1].top).toBe(170);

    setOptions({});
    reference.style.top = '180px';
    await vi.waitFor(() => expect(getRects()[1].top).toBe(200));

    setOptions({trackAnchor: false});
    await nextFrames();
    reference.style.top = '150px';
    await nextFrames();
    expect(getRects()[1].top).toBe(200);
  });

  test('marks an anchor that is scrolled out of view', async () => {
    document.body.style.height = '5000px';
    start();
    window.scrollTo(0, 500);
    await nextFrames();
    expect(floating.hasAttribute('data-anchor-hidden')).toBe(true);

    window.scrollTo(0, 0);
    await nextFrames();
    expect(floating.hasAttribute('data-anchor-hidden')).toBe(false);
  });

  test.each(['ltr', 'rtl'] as const)('resolves a logical side in %s', (dir) => {
    const side = dir === 'rtl' ? 'left' : 'right';
    floating.dir = dir;
    start({side: 'inline-end', keepPlacement: true});
    expect(floating.dataset.side).toBe(side);

    floating.dir = dir === 'rtl' ? 'ltr' : 'rtl';
    update();
    expect(floating.dataset.side).toBe(dir === 'rtl' ? 'right' : 'left');
  });

  test.runIf(inBrowser && 'currentCSSZoom' in document.body)(
    'accounts for CSS zoom',
    () => {
      (floating.style as any).zoom = '2';
      start();

      const [a, f] = getRects();
      expect(f.top).toBe(a.bottom);
      expect(f.left).toBe(a.left - 10);
    },
  );

  test('does not report a loop when an update resizes the floating element', async () => {
    const loopErrors: string[] = [];
    const onError = (event: ErrorEvent) => {
      if (event.message.includes('ResizeObserver loop')) {
        loopErrors.push(event.message);
        event.preventDefault();
      }
    };
    window.addEventListener('error', onError);
    reference.style.top = `${window.innerHeight - 200}px`;
    start({
      onPosition({side}) {
        floating.style.width = side === 'top' ? '120px' : '80px';
      },
    });
    await nextFrames();

    floating.style.height = '195px';
    await nextFrames();

    expect(floating.dataset.side).toBe('top');
    expect(floating.style.width).toBe('120px');
    expect(loopErrors).toEqual([]);
    window.removeEventListener('error', onError);
  });

  test('follows an anchor that was empty at first', async () => {
    const spacer = document.createElement('div');
    spacer.style.height = '20px';
    reference.before(spacer);
    reference.style.cssText = 'width: 100px; height: 40px; display: none;';
    start();
    await nextFrames();
    reference.style.display = 'block';
    await nextFrames();

    spacer.style.height = '70px';
    await vi.waitFor(() => {
      const [a, f] = getRects();
      expect(f.top).toBe(a.bottom);
    });
  });
});
