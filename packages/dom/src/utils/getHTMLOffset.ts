import type {NodeScroll} from '../types';
import {getWindowScrollBarX} from './getWindowScrollBarX';

export function getHTMLOffset(
  documentElement: HTMLElement,
  scroll: NodeScroll,
  isFixed: boolean,
) {
  const htmlRect = documentElement.getBoundingClientRect();
  return {
    x: getWindowScrollBarX(documentElement, htmlRect),
    y: isFixed ? 0 : htmlRect.top + scroll.scrollTop,
  };
}
