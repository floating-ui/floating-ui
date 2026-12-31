import type {Platform} from '../types';
import {getRectRelativeToOffsetParent} from '../utils/getRectRelativeToOffsetParent';
import {getOffsetParent} from './getOffsetParent';

export const getElementRects: Platform['getElementRects'] = async function (
  this: Platform,
  {reference, floating, strategy},
) {
  const {width, height} = await this.getDimensions(floating);

  return {
    reference: getRectRelativeToOffsetParent(
      reference,
      await (this.getOffsetParent || getOffsetParent)(floating),
      strategy,
      floating,
    ),
    floating: {x: 0, y: 0, width, height},
  };
};
