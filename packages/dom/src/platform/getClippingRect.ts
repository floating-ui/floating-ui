import type {Boundary, Rect, RootBoundary, Strategy} from '@floating-ui/core';
import {max, min} from '@floating-ui/utils';
import {
  getComputedStyle,
  getDocumentElement,
  getParentNode,
  getWindow,
  isContainingBlock,
  isElement,
  isHTMLElement,
  isLastTraversableNode,
  isOverflowStyle,
  isTopLayer,
} from '@floating-ui/utils/dom';

import type {Platform, ReferenceElement} from '../types';
import {getDocumentRect} from '../utils/getDocumentRect';
import {getPaddingBox} from '../utils/getPaddingBox';
import {getViewportRect} from '../utils/getViewportRect';
import {getVisualOffsets} from '../utils/getVisualOffsets';

type PlatformWithCache = Platform & {
  _c: Map<ReferenceElement, Element[]>;
};

function getClippingAncestorRect(
  element: Element,
  clippingAncestor: Element | RootBoundary,
  strategy: Strategy,
): Rect {
  if (
    clippingAncestor === 'viewport' ||
    clippingAncestor === 'layoutViewport'
  ) {
    return getViewportRect(element, strategy, clippingAncestor);
  }

  if (clippingAncestor === 'document') {
    return getDocumentRect(getDocumentElement(element));
  }

  if (isElement(clippingAncestor)) {
    return getPaddingBox(clippingAncestor);
  }

  const visualOffsets = getVisualOffsets(getWindow(element));
  return {
    x: clippingAncestor.x - visualOffsets.x,
    y: clippingAncestor.y - visualOffsets.y,
    width: clippingAncestor.width,
    height: clippingAncestor.height,
  };
}

// A "clipping ancestor" is an `overflow` element with the characteristic of
// clipping (or hiding) child elements. This returns all clipping ancestors
// of the given element up the tree.
function getClippingElementAncestors(
  element: Element,
  cache: PlatformWithCache['_c'],
): Array<Element> {
  const cached = cache.get(element);
  if (cached) {
    return cached;
  }

  const result: Array<Element> = [];
  // Position of the containing block chain below the current node.
  let position = '';

  let currentNode: Node = element;

  // https://developer.mozilla.org/en-US/docs/Web/CSS/Containing_block#identifying_the_containing_block
  while (isElement(currentNode) && !isLastTraversableNode(currentNode)) {
    const css = getComputedStyle(currentNode);

    // A non-containing ancestor does not clip the element when the chain
    // below it escapes it: a fixed chain escapes all ancestors up to the
    // next containing block, an absolute chain escapes static ancestors.
    if (
      !(
        position === 'fixed' ||
        (position === 'absolute' && css.position === 'static')
      ) ||
      isContainingBlock(css)
    ) {
      position = css.position;

      if (
        currentNode !== element &&
        isHTMLElement(currentNode) &&
        isOverflowStyle(css)
      ) {
        result.push(currentNode);
      }
    }

    // Ancestors of a top-layer element cannot clip its descendants.
    if (isTopLayer(currentNode)) {
      break;
    }
    currentNode = getParentNode(currentNode);
  }

  cache.set(element, result);
  return result;
}

// Gets the maximum area that the element is visible in due to any number of
// clipping ancestors.
export function getClippingRect(
  this: PlatformWithCache,
  {
    element,
    boundary,
    rootBoundary,
    strategy,
  }: {
    element: Element;
    boundary: Boundary;
    rootBoundary: RootBoundary;
    strategy: Strategy;
  },
): Rect {
  const clippingAncestors: Array<Element | RootBoundary> =
    boundary !== 'clippingAncestors'
      ? ([] as Array<Element | RootBoundary>).concat(boundary)
      : isTopLayer(element)
        ? []
        : getClippingElementAncestors(element, this._c);

  let x = -Infinity;
  let y = -Infinity;
  let right = Infinity;
  let bottom = Infinity;

  for (const clippingAncestor of [...clippingAncestors, rootBoundary]) {
    const rect = getClippingAncestorRect(element, clippingAncestor, strategy);
    x = max(rect.x, x);
    y = max(rect.y, y);
    right = min(rect.x + rect.width, right);
    bottom = min(rect.y + rect.height, bottom);
  }

  return {width: right - x, height: bottom - y, x, y};
}
