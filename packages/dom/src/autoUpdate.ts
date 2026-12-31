import {
  getOverflowAncestors,
  getRectKey,
  trackElements,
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

  const stopTracking = trackElements(
    referenceEl,
    floating,
    ancestors,
    update,
    ancestorScroll,
    ancestorResize,
    elementResize,
    layoutShift,
    !animationFrame,
  );
  let frameId = 0;
  let frameRect: string | undefined;
  let stopped = false;

  function frameLoop() {
    const nextRect = getRectKey(reference.getBoundingClientRect());
    if (frameRect && frameRect !== nextRect) {
      update();
    }
    frameRect = nextRect;
    if (!stopped) {
      frameId = requestAnimationFrame(frameLoop);
    }
  }

  animationFrame && frameLoop();
  update();

  return () => {
    stopped = true;
    stopTracking();
    animationFrame && cancelAnimationFrame(frameId);
  };
}
