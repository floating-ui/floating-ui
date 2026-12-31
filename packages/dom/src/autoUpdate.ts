import {type ClientRectObject, floor, min} from '@floating-ui/utils';
import {
  getDocumentElement,
  getOverflowAncestors,
  getWindow,
} from '@floating-ui/utils/dom';

import type {FloatingElement, ReferenceElement} from './types';
import {unwrapElement} from './utils/unwrapElement';

export interface AutoUpdateOptions {
  /**
   * Whether to update the position when an overflow ancestor is scrolled.
   * @default true
   */
  ancestorScroll?: boolean | undefined;
  /**
   * Whether to update the position when an overflow ancestor is resized. This
   * uses the native `resize` event.
   * @default true
   */
  ancestorResize?: boolean | undefined;
  /**
   * Whether to update the position when either the reference or floating
   * elements resized. This uses a `ResizeObserver`.
   * @default true
   */
  elementResize?: boolean | undefined;
  /**
   * Whether to update the position when the reference relocated on the screen
   * due to layout shift.
   * @default true
   */
  layoutShift?: boolean | undefined;
  /**
   * Whether to update on every animation frame if necessary. Only use if you
   * need to update the position in response to an animation using transforms.
   * @default false
   */
  animationFrame?: boolean | undefined;
}

function getRectKey({left, top, width, height}: ClientRectObject) {
  return [left, top, width, height].join();
}

/**
 * Automatically updates the position of the floating element when necessary.
 * Should only be called when the floating element is mounted on the DOM or
 * visible on the screen.
 * @returns cleanup function that should be invoked when the floating element is
 * removed from the DOM or hidden from the screen.
 * @see https://floating-ui.com/docs/autoUpdate
 */
export function autoUpdate(
  reference: ReferenceElement,
  floating: FloatingElement | null,
  update: () => void,
  options: AutoUpdateOptions = {},
) {
  const {
    ancestorScroll = true,
    ancestorResize = true,
    elementResize = typeof ResizeObserver === 'function',
    layoutShift = typeof IntersectionObserver === 'function',
    animationFrame = false,
  } = options;

  const referenceEl = unwrapElement(reference);
  const moveWindow = referenceEl && layoutShift && getWindow(referenceEl);
  // Each instance listens on the scroll containers themselves instead of sharing
  // a listener: one that runs earlier or later than the order of registration
  // can measure before another listener, or a parent floating element's update,
  // has moved the elements.
  const ancestors = new Set<EventTarget>();
  if (ancestorScroll || ancestorResize) {
    [referenceEl, floating].forEach((element) => {
      if (element) {
        getOverflowAncestors(element).forEach((ancestor) =>
          ancestors.add(ancestor),
        );
      }
    });
  }

  let resizeObserver: ResizeObserver | null = null;
  let io: IntersectionObserver | null = null;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let reobserveFrame = 0;
  let frameId = 0;
  let frameRect: string | undefined;
  let stopped = false;
  // Kept across resizes of the reference, so that a clipped reference doesn't
  // have to find its visible ratio again.
  let lastThreshold = 1;

  function run() {
    // Another instance's update can call the cleanup function while an event or
    // observer entry for this one is already queued.
    stopped || update();
  }

  function disconnectMove() {
    clearTimeout(timeoutId);
    io?.disconnect();
  }

  // https://samthor.au/2021/observing-dom/
  function observeMove(threshold = 1) {
    if (!referenceEl || !layoutShift || stopped) {
      return;
    }

    const root = getDocumentElement(referenceEl);
    const rect = referenceEl.getBoundingClientRect();
    const {left, top, width, height} = rect;

    // Keep the current observer while the reference is empty. It can still detect
    // the reference getting a size in ways that don't resize its content box,
    // such as from padding.
    if (!width || !height) {
      return;
    }

    lastThreshold = threshold;
    disconnectMove();

    let isFirstUpdate = true;
    const options = {
      rootMargin: [
        top,
        root.clientWidth - left - width,
        root.clientHeight - top - height,
        left,
      ]
        .map((inset) => `${-floor(inset)}px`)
        .join(' '),
      // Older Chrome versions can report a ratio slightly above 1, which the
      // constructor rejects.
      threshold: min(threshold, 1),
    };
    const handleObserve = ([
      {intersectionRatio},
    ]: IntersectionObserverEntry[]) => {
      // The entry is a snapshot, so the reference may have moved since the
      // intersection was computed. The ratio can't be trusted in that case.
      // Any entry after the first means it was clipped or revealed in place.
      if (
        !isFirstUpdate ||
        getRectKey(rect) !== getRectKey(referenceEl.getBoundingClientRect())
      ) {
        refresh();
      } else if (!intersectionRatio) {
        // If the reference is clipped in place, the ratio is 0. Throttle to
        // prevent an infinite loop.
        lastThreshold = 1e-7;
        timeoutId = setTimeout(() => refresh(lastThreshold), 1000);
      } else if (intersectionRatio !== threshold) {
        // The layout may have changed since the last update, even if the
        // reference didn't move, so finding the visible ratio also updates.
        refresh(intersectionRatio);
      }
      isFirstUpdate = false;
    };

    // Older browsers don't support a `document` as the root and will throw an
    // error.
    try {
      io = new IntersectionObserver(handleObserve, {
        ...options,
        // Handle <iframe>s
        root: root.ownerDocument,
      });
    } catch (_e) {
      io = new IntersectionObserver(handleObserve, options);
    }

    io.observe(referenceEl);
  }

  // Observes the area the update starts from, so that movement caused by the
  // update itself is detected.
  function refresh(threshold?: number) {
    // `observeMove` keeps the pending retry if the reference is now empty.
    clearTimeout(timeoutId);
    observeMove(threshold);
    run();
  }

  // The window is one of the ancestors, so its other listener already updates
  // unless `ancestorResize` is disabled.
  function handleResize() {
    ancestorResize ? observeMove() : refresh();
  }

  function frameLoop() {
    const nextRect = getRectKey(reference.getBoundingClientRect());
    if (frameRect && frameRect !== nextRect) {
      run();
    }
    frameRect = nextRect;
    if (!stopped) {
      frameId = requestAnimationFrame(frameLoop);
    }
  }

  ancestors.forEach((ancestor) => {
    ancestorScroll && ancestor.addEventListener('scroll', update);
    ancestorResize && ancestor.addEventListener('resize', update);
  });
  moveWindow && moveWindow.addEventListener('resize', handleResize);

  observeMove();

  if (elementResize) {
    let extraPass = false;
    let floatingSize: string | undefined;

    resizeObserver = new ResizeObserver((entries) => {
      let changed = false;
      let referenceResized = false;

      entries.forEach(({target, contentRect}) => {
        if (target !== floating) {
          changed = referenceResized = true;
          return;
        }

        // Observing the floating element again delivers its current size, which
        // only needs an update if it changed in the meantime. Read it only for
        // this entry: test mocks often omit `contentRect` on others.
        const size = `${contentRect.width},${contentRect.height}`;
        // Keep one extra pass after the reference resizes (including the
        // initial observation): styles applied after positioning, such as
        // placement-dependent padding or transitions, can depend on it.
        changed = changed || extraPass || size !== floatingSize;
        extraPass = false;
        floatingSize = size;
      });

      if (!changed) {
        return;
      }

      // Observe the reference's new area before the update can move it.
      referenceResized && observeMove(lastThreshold);
      extraPass = referenceResized;

      if (floating) {
        // The update can resize the floating element (e.g. via the `size`
        // middleware). A resize inside the delivery that caused it is reported
        // as a "ResizeObserver loop", so stop observing it until the next frame.
        // https://github.com/floating-ui/floating-ui/issues/1740
        resizeObserver?.unobserve(floating);
        cancelAnimationFrame(reobserveFrame);
        reobserveFrame = requestAnimationFrame(() => {
          resizeObserver?.observe(floating);
        });
      }

      run();
    });

    referenceEl && !animationFrame && resizeObserver.observe(referenceEl);
    floating && resizeObserver.observe(floating);
  }

  animationFrame && frameLoop();
  run();

  return () => {
    stopped = true;
    ancestors.forEach((ancestor) => {
      ancestorScroll && ancestor.removeEventListener('scroll', update);
      ancestorResize && ancestor.removeEventListener('resize', update);
    });
    moveWindow && moveWindow.removeEventListener('resize', handleResize);
    disconnectMove();
    resizeObserver?.disconnect();
    resizeObserver = null;
    animationFrame && cancelAnimationFrame(frameId);
  };
}
