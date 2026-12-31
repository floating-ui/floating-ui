import {
  getFrameElement,
  getNodeName,
  getParentNode,
  getWindow,
  trackElements,
} from '@floating-ui/utils/dom';

import type {ReferenceElement} from '../types';
import {unwrapElement} from '../utils/unwrapElement';

export interface TrackOptions {
  /**
   * Whether to follow the anchor as it scrolls, resizes or moves. When `false`,
   * only resizing the window updates the position.
   * @default true
   */
  trackAnchor?: boolean | undefined;
}

/**
 * Calls `update` in a microtask after the anchor or the floating element may
 * have moved or resized, once for everything that changes in the same task.
 */
export function trackPosition(
  reference: ReferenceElement,
  floating: HTMLElement,
  update: () => void,
  options: TrackOptions = {},
): () => void {
  const {trackAnchor = true} = options;
  const anchor: Element | undefined = unwrapElement(reference);
  const targets = new Set<EventTarget>();
  // Scrolling the context element, such as an editor, can move a virtual anchor
  // inside it.
  if (anchor && anchor !== reference) {
    targets.add(anchor);
  }
  let isPending = false;
  let isStopped = false;

  // Scroll events on elements don't bubble, so listen on every ancestor. Unlike
  // `getOverflowAncestors`, this includes those that only scroll later.
  [anchor, floating].forEach((element) => {
    let node: Node | null | undefined = element;
    while (node) {
      if (getNodeName(node) === 'html') {
        const win = getWindow(node);
        targets.add(win);
        if (win.visualViewport) {
          targets.add(win.visualViewport);
        }
        node = getFrameElement(win);
      } else {
        node = getParentNode(node);
        targets.add(node);
      }
    }
  });

  const stop = trackElements(
    anchor,
    floating,
    targets,
    () => {
      if (!isPending) {
        isPending = true;
        queueMicrotask(() => {
          isPending = false;
          if (!isStopped) {
            update();
          }
        });
      }
    },
    trackAnchor,
    true,
    trackAnchor && typeof ResizeObserver === 'function',
    trackAnchor && typeof IntersectionObserver === 'function',
    true,
  );

  return () => {
    isStopped = true;
    stop();
  };
}
