import type {NodeScroll} from '../types';
import {getWindowScrollBarX, isStaticHTML} from './getWindowScrollBarX';

export function getHTMLOffset(
  documentElement: HTMLElement,
  scroll: NodeScroll,
) {
  if (isStaticHTML(documentElement)) {
    // These differ in quirks mode, where the <html> isn't the scroller.
    return {x: scroll.scrollLeft - documentElement.scrollLeft, y: 0};
  }

  const htmlRect = documentElement.getBoundingClientRect();
  const x =
    htmlRect.left +
    scroll.scrollLeft -
    getWindowScrollBarX(documentElement, htmlRect);
  const y = htmlRect.top + scroll.scrollTop;

  return {
    x,
    y,
  };
}
