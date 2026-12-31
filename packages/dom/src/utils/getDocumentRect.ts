import type {Rect} from '@floating-ui/core';
import {max} from '@floating-ui/utils';
import {getComputedStyle} from '@floating-ui/utils/dom';

import {getStaticHTMLMargin} from './getStaticHTMLMargin';

// Gets the entire size of the scrollable document area, even extending outside
// of the `<html>` and `<body>` rect bounds if horizontally scrollable.
export function getDocumentRect(html: HTMLElement): Rect {
  const body = html.ownerDocument.body || html;
  const clientWidth = max(html.clientWidth, body.clientWidth);
  const width = max(html.scrollWidth, body.scrollWidth, clientWidth);

  return {
    width,
    height: max(
      html.scrollHeight,
      html.clientHeight,
      body.scrollHeight,
      body.clientHeight,
    ),
    x:
      html.getBoundingClientRect().left -
      getStaticHTMLMargin(html).x +
      (getComputedStyle(body).direction === 'rtl' ? clientWidth - width : 0),
    y: -html.scrollTop,
  };
}
