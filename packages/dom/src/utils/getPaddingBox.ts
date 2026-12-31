import {getScale} from '../platform/getScale';

// The viewport-relative padding box (excluding scrollbars) and scale.
export function getPaddingBox(element: Element) {
  const rect = element.getBoundingClientRect();
  const scale = getScale(element);

  return {
    x: rect.left + element.clientLeft * scale.x,
    y: rect.top + element.clientTop * scale.y,
    width: element.clientWidth * scale.x,
    height: element.clientHeight * scale.y,
    scale,
    bar: 0,
  };
}
