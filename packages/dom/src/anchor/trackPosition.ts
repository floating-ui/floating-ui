import {
  getDocumentElement,
  getFrameElement,
  getParentNode,
  getWindow,
  trackElements,
} from '@floating-ui/utils/dom';

import type {ReferenceElement} from '../types';
import {unwrapElement} from '../utils/unwrapElement';

/**
 * Calls `update` in a microtask after the anchor or the floating element may
 * have moved or resized, once for everything that changes in the same task.
 * Without `trackAnchor`, only after the window resizes.
 */
export function trackPosition(
  reference: ReferenceElement,
  floating: HTMLElement,
  update: () => void,
  trackAnchor = true,
): () => void {
  const anchor: Element | undefined = unwrapElement(reference);
  const targets = new Set<EventTarget>();
  // Scrolling the context element, such as an editor, can move a virtual anchor
  // inside it.
  if (anchor && anchor !== reference) {
    targets.add(anchor);
  }
  let isPending = false;

  // Scroll events on elements don't bubble, so listen on every ancestor. Unlike
  // `getOverflowAncestors`, this includes those that only scroll later.
  [anchor, floating].forEach((element) => {
    let node: Node | null | undefined = element;
    while (node) {
      if (node === getDocumentElement(node)) {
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

  return trackElements(
    anchor,
    floating,
    targets,
    () => {
      if (!isPending) {
        isPending = true;
        queueMicrotask(() => {
          isPending = false;
          update();
        });
      }
    },
    trackAnchor
      ? {}
      : {ancestorScroll: false, elementResize: false, layoutShift: false},
  );
}
