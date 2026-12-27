import type {Dimensions} from '@floating-ui/core';
import {round} from '@floating-ui/utils';
import {getComputedStyle, isHTMLElement} from '@floating-ui/utils/dom';

export function getCssDimensions(element: Element): Dimensions & {$: boolean} {
  const css = getComputedStyle(element);
  // In testing environments, the `width` and `height` properties are empty
  // strings for SVG elements, returning NaN. Fallback to `0` in this case.
  const width = parseFloat(css.width) || 0;
  const height = parseFloat(css.height) || 0;

  if (isHTMLElement(element)) {
    const {offsetWidth, offsetHeight} = element;
    if (round(width) !== offsetWidth || round(height) !== offsetHeight) {
      return {width: offsetWidth, height: offsetHeight, $: true};
    }
  }

  return {width, height, $: false};
}
