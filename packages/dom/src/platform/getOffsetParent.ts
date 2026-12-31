import {
  getComputedStyle,
  getContainingBlock,
  getDocumentElement,
  getParentNode,
  getWindow,
  isContainingBlock,
  isElement,
  isHTMLElement,
  isLastTraversableNode,
  isTableElement,
  isTopLayer,
} from '@floating-ui/utils/dom';
import {isStaticPositioned} from '../utils/isStaticPositioned';

type Polyfill = (element: HTMLElement) => Element | null;

// Gets the closest ancestor positioned element. Handles some edge cases,
// such as table ancestors and cross browser bugs.
export function getOffsetParent(
  element: Element,
  polyfill?: Polyfill,
): Element | Window {
  const win = getWindow(element);

  if (isTopLayer(element)) {
    return win;
  }

  let offsetParent: Element | null = element;

  if (!isHTMLElement(element)) {
    while (
      !isLastTraversableNode(
        (offsetParent = getParentNode(offsetParent) as Element),
      )
    ) {
      if (isElement(offsetParent) && !isStaticPositioned(offsetParent)) {
        return offsetParent;
      }
    }
    return win;
  }

  do {
    offsetParent =
      isHTMLElement(offsetParent) &&
      getComputedStyle(offsetParent).position !== 'fixed'
        ? polyfill
          ? polyfill(offsetParent)
          : offsetParent.offsetParent
        : null;

    // Firefox returns the <html> element as the offsetParent if it's
    // non-static, while Chrome and Safari return the <body> element. The <body>
    // element must be used to perform the correct calculations even if the
    // <html> element is non-static.
    if (
      !polyfill &&
      offsetParent &&
      offsetParent === getDocumentElement(element)
    ) {
      offsetParent = offsetParent.ownerDocument.body;
    }
  } while (
    offsetParent &&
    isTableElement(offsetParent) &&
    isStaticPositioned(offsetParent) &&
    !isContainingBlock(offsetParent)
  );

  if (!offsetParent) {
    return getContainingBlock(element) || win;
  }

  return isLastTraversableNode(offsetParent) &&
    isStaticPositioned(offsetParent) &&
    !isContainingBlock(offsetParent)
    ? win
    : offsetParent;
}
