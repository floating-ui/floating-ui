import {getComputedStyle} from '@floating-ui/utils/dom';

export function isStaticPositioned(element: Element): boolean {
  const {position} = getComputedStyle(element);
  return !position || position === 'static';
}
