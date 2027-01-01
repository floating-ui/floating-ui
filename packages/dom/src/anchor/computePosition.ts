import {clamp, createCoords} from '@floating-ui/utils';
import {
  getComputedStyle,
  getDocumentElement,
  getFrameElement,
  getNodeName,
  getParentNode,
  getWindow,
  isContainingBlock,
  isElement,
  isHTMLElement,
  isOverflowElement,
  isOverflowStyle,
  isTopLayer,
} from '@floating-ui/utils/dom';

import {getScale} from '../platform/getScale';
import {isRTL} from '../platform/isRTL';
import {getCssDimensions} from '../utils/getCssDimensions';
import {getCurrentCSSZoom} from '../utils/getCurrentCSSZoom';
import {getViewportRect} from '../utils/getViewportRect';
import {getVisualOffsets} from '../utils/getVisualOffsets';
import {unwrapElement} from '../utils/unwrapElement';
import type {
  Align,
  ClientRectObject,
  Dimensions,
  PhysicalSide,
  AnchorOptions,
  PositionResult,
  Rect,
  ReferenceElement,
  Side,
} from './types';

const OPPOSITE = {
  top: 'bottom',
  bottom: 'top',
  left: 'right',
  right: 'left',
} as const;

// The edges and the length of an axis.
const AXES = {
  x: ['left', 'right', 'width'],
  y: ['top', 'bottom', 'height'],
} as const;

const MAX_RESTARTS = 50;

const isYAxis = (side: Side) => side === 'top' || side === 'bottom';

function getPhysicalSide(side: Side, isRtl: boolean): PhysicalSide {
  if (side === 'inline-start') {
    return isRtl ? 'right' : 'left';
  }
  return side === 'inline-end' ? (isRtl ? 'left' : 'right') : side;
}

/**
 * Walks up from an element with the given CSS position. An ancestor that its
 * containing block chain escapes doesn't clip it, and neither do the ancestors
 * of a top layer element.
 */
function getAncestors(element: Element, position: string) {
  const clippers: Element[] = [];
  // Knows the containing blocks that styles don't tell, but can also be a
  // static <body>, table part or element with a different zoom.
  const offsetParent =
    position === 'absolute' && isHTMLElement(element) && element.offsetParent;
  let container: Element | undefined;
  let node: Node = element;

  while (isElement(node) && !isTopLayer(node)) {
    node = getParentNode(node);
    if (!isElement(node) || getNodeName(node) === 'html') {
      break;
    }

    const style = getComputedStyle(node);
    if (style.display === 'contents') {
      continue;
    }

    if (
      isContainingBlock(style) ||
      (node === offsetParent &&
        !/^(body|t.*)$/.test(getNodeName(node)) &&
        getCurrentCSSZoom(node) === getCurrentCSSZoom(element)) ||
      (position !== 'fixed' &&
        (position !== 'absolute' || style.position !== 'static'))
    ) {
      position = style.position;
      container ||= node;
      if (
        getNodeName(node) !== 'body' &&
        isHTMLElement(node) &&
        isOverflowStyle(style)
      ) {
        clippers.push(node);
      }
    }
  }

  return {container, clippers};
}

/**
 * The area an element is visible in, in client coordinates.
 */
function getClip(
  element: Element,
  clippers: Array<Element | Rect>,
  rootBoundary?: 'layoutViewport',
) {
  const visualOffsets = getVisualOffsets(getWindow(element));
  const viewport = getViewportRect(element, 'absolute', rootBoundary);
  let left = viewport.x;
  let top = viewport.y;
  let right = left + viewport.width;
  let bottom = top + viewport.height;

  clippers.forEach((clipper) => {
    let {x, y, width, height} = clipper as Rect;
    if (isElement(clipper)) {
      const rect = clipper.getBoundingClientRect();
      const scale = getScale(clipper);
      x = rect.left + clipper.clientLeft * scale.x;
      y = rect.top + clipper.clientTop * scale.y;
      width = clipper.clientWidth * scale.x;
      height = clipper.clientHeight * scale.y;
    } else {
      x -= visualOffsets.x;
      y -= visualOffsets.y;
    }
    left = Math.max(left, x);
    top = Math.max(top, y);
    right = Math.min(right, x + width);
    bottom = Math.min(bottom, y + height);
  });

  return {left, top, right, bottom};
}

/**
 * Computes where the floating element goes next to its anchor, and sets the CSS
 * variables that depend on it: `--available-width`, `--available-height`,
 * `--anchor-width`, `--anchor-height` and `--transform-origin`. Reads layout
 * once, and again only when the available size resizes the floating element.
 */
export function computePosition(
  reference: ReferenceElement,
  floating: HTMLElement,
  options: AnchorOptions = {},
  rtl = isRTL(floating),
): PositionResult {
  const {
    side: sideOption = 'bottom',
    align: initialAlign = 'center',
    sideOffset = 0,
    alignOffset = 0,
    collisionBoundary,
    collisionPadding = 5,
    collisionAvoidance: {
      side: avoidSide = 'flip',
      align: avoidAlign = 'flip',
      fallbackAxisSide = 'none',
    } = {},
    sticky,
    arrow,
    arrowPadding = 5,
    positionMethod = 'absolute',
    getAnchorRect,
  } = options;

  const flipsSide = avoidSide === 'flip';
  const shiftsSide = avoidSide === 'shift';
  // Flipping the alignment could end up changing the side, which `shift` never
  // does.
  const flipsAlign = avoidAlign === 'flip' && !shiftsSide;
  const shiftsAlign = avoidAlign !== 'none';
  const crossShift = sticky || shiftsSide;
  const canShift = shiftsAlign || crossShift;

  const html = getDocumentElement(floating);
  const win = getWindow(floating);
  const dpr = win.devicePixelRatio || 1;
  const referenceElement = unwrapElement(reference) as Element | undefined;
  const isVirtual = referenceElement !== reference;
  const initialSide = getPhysicalSide(sideOption, rtl);
  const {container, clippers} = getAncestors(floating, positionMethod);
  const boundary: Array<Element | Rect> =
    !collisionBoundary || collisionBoundary === 'clipping-ancestors'
      ? clippers
      : ([] as Array<Element | Rect>).concat(collisionBoundary);

  // The client coordinates and the scale of the space it's placed in.
  let originX!: number;
  let originY!: number;
  let scale!: {x: number; y: number};
  let clip!: ReturnType<typeof getClip>;
  let shiftClip!: typeof clip;
  let clientRect!: ClientRectObject;
  let dimensions!: Dimensions;
  // The anchor's rect in client coordinates, and in that space.
  let rect!: Pick<ClientRectObject, 'left' | 'top' | 'width' | 'height'>;
  let anchor!: Rect;
  // The anchor and the iframes it's in, each with the anchor's rect in the
  // client coordinates of its document.
  let visibility!: Array<[Element, typeof rect]>;

  let side = initialSide;
  let align = initialAlign;
  // The axis the floating element is aligned along.
  let axis = 'x' as 'x' | 'y';
  let sideAxis = 'y' as typeof axis;
  // Whether it's before the anchor on the side axis.
  let isBefore = false;
  let distance = 0;
  const position = {x: 0, y: 0};
  let shifted = {x: 0, y: 0};

  let isSized = false;
  let isRealigned = false;
  let arrowOffset = 0;
  let centerOffset = 0;

  function measure() {
    const zoom = getCurrentCSSZoom(floating);
    if (container) {
      const containerRect = container.getBoundingClientRect();
      // The viewport, not the <body>, scrolls unless the <html> has its own
      // overflow.
      const scrolls =
        getNodeName(container) !== 'body' || isOverflowElement(html);
      scale = getScale(container);
      originX =
        containerRect.left +
        (container.clientLeft - (scrolls ? container.scrollLeft : 0)) * scale.x;
      originY =
        containerRect.top +
        (container.clientTop - (scrolls ? container.scrollTop : 0)) * scale.y;
      // The floating element's coordinates are in its own zoom.
      const relativeZoom = zoom / getCurrentCSSZoom(container);
      scale = {x: scale.x * relativeZoom, y: scale.y * relativeZoom};
    } else {
      const htmlRect = html.getBoundingClientRect();
      const visualOffsets = getVisualOffsets(win);
      const isFixed = positionMethod === 'fixed';
      scale = createCoords(zoom);
      // `left` holds the width of a scrollbar on the left, which offsets fixed
      // elements too.
      originX =
        htmlRect.left + (isFixed ? html.scrollLeft - visualOffsets.x : 0);
      originY = isFixed ? -visualOffsets.y : htmlRect.top;
    }

    clip = getClip(floating, boundary);
    // Pinch zoom and on-screen keyboards shouldn't move it around.
    shiftClip = getClip(floating, boundary, 'layoutViewport');
    clientRect = reference.getBoundingClientRect() as ClientRectObject;
    dimensions = getCssDimensions(floating);
  }

  // Uses the current side and alignment, without avoiding collisions.
  function place() {
    rect = getAnchorRect?.(reference, side) || clientRect;
    let {left: x, top: y, width, height} = rect;
    let frameWindow = referenceElement && getWindow(referenceElement);
    let frame = frameWindow && getFrameElement(frameWindow);
    visibility = [[referenceElement || html, rect]];

    while (frame && frameWindow !== win) {
      const frameRect = frame.getBoundingClientRect();
      const frameScale = getScale(frame);
      const {paddingLeft, paddingTop} = getComputedStyle(frame);
      x =
        frameRect.left +
        (x + frame.clientLeft + parseFloat(paddingLeft)) * frameScale.x;
      y =
        frameRect.top +
        (y + frame.clientTop + parseFloat(paddingTop)) * frameScale.y;
      width *= frameScale.x;
      height *= frameScale.y;
      visibility.push([frame, {left: x, top: y, width, height}]);
      frameWindow = getWindow(frame);
      frame = getFrameElement(frameWindow);
    }

    anchor = {
      x: (x - originX) / scale.x,
      y: (y - originY) / scale.y,
      width: width / scale.x,
      height: height / scale.y,
    };

    axis = isYAxis(side) ? 'x' : 'y';
    sideAxis = axis === 'x' ? 'y' : 'x';
    isBefore = side === 'top' || side === 'left';

    const length = AXES[axis][2];
    const sideLength = AXES[sideAxis][2];
    const data = {
      side,
      align,
      anchor: {width: anchor.width, height: anchor.height},
      floating: {width: dimensions.width, height: dimensions.height},
    };
    const crossOffset =
      (typeof alignOffset === 'function' ? alignOffset(data) : alignOffset) ||
      0;
    const halfSpace = anchor[length] / 2 - dimensions[length] / 2;
    distance =
      (typeof sideOffset === 'function' ? sideOffset(data) : sideOffset) || 0;

    position[sideAxis] =
      anchor[sideAxis] +
      (isBefore
        ? -dimensions[sideLength] - distance
        : anchor[sideLength] + distance);
    position[axis] =
      anchor[axis] +
      halfSpace +
      (align === 'center'
        ? crossOffset
        : (halfSpace - crossOffset) * (align === 'end' ? 1 : -1)) *
        (rtl && axis === 'x' ? -1 : 1);
  }

  function getPadding(edge: PhysicalSide) {
    return typeof collisionPadding === 'number'
      ? collisionPadding
      : collisionPadding[edge] || 0;
  }

  // How far the floating element overflows each edge of an area.
  function getOverflow(area: typeof clip, isFlip?: boolean) {
    const getEdge = (edge: PhysicalSide) => {
      const edgeAxis = isYAxis(edge) ? 'y' : 'x';
      const isStart = edge === 'top' || edge === 'left';
      const coord =
        (edgeAxis === 'x' ? originX : originY) +
        (position[edgeAxis] + (isStart ? 0 : dimensions[AXES[edgeAxis][2]])) *
          scale[edgeAxis];
      let padding = getPadding(edge);
      // Give flip one extra pixel on every edge to let capped popups flip, and
      // another on the opposite edge to favor the requested side when the iOS
      // keyboard centers the input in the viewport. Once the popup has been
      // sized in this pass, accept its new cap. Sticky popups can use the
      // whole boundary on either side, so their cap doesn't depend on the side.
      if (isFlip && (!isSized || sticky)) {
        padding += initialSide === OPPOSITE[edge] ? 2 : 1;
      }
      const value =
        ((isStart ? area[edge] - coord : coord - area[edge]) + padding) /
        scale[edgeAxis];
      // Scaled layouts add floating-point noise to elements that fit exactly.
      return isFlip && Math.abs(value) < 1e-4 ? 0 : value;
    };

    return {
      top: getEdge('top'),
      right: getEdge('right'),
      bottom: getEdge('bottom'),
      left: getEdge('left'),
    };
  }

  function shift() {
    const {x, y} = position;
    // A keyboard can hide either edge of a sticky popup. Popups that never
    // flip, such as context menus, stay put during pinch zoom instead.
    const overflow = getOverflow(sticky && flipsSide ? clip : shiftClip);

    (['x', 'y'] as const).forEach((shiftAxis) => {
      const [start, end, length] = AXES[shiftAxis];
      const isSideAxis = shiftAxis === sideAxis;
      let coord = position[shiftAxis];

      if (isSideAxis ? crossShift : shiftsAlign) {
        coord = clamp(coord + overflow[start], coord, coord - overflow[end]);
      }

      // Stop before the popup detaches from its anchor.
      if (!sticky) {
        let before = 0;
        let after = 0;
        if (!isSideAxis) {
          after = arrow
            ? -(
                arrow.getBoundingClientRect()[length] +
                getPadding(start) +
                getPadding(end)
              ) / 2
            : 0;
          before = -after;
        } else if (isBefore) {
          before = -distance;
        } else {
          after = distance;
        }
        // The offsets can already place it further away.
        const placed = position[shiftAxis];
        coord = clamp(
          Math.min(anchor[shiftAxis] - dimensions[length] + before, placed),
          coord,
          Math.max(anchor[shiftAxis] + anchor[length] + after, placed),
        );
      }

      position[shiftAxis] = coord;
    });

    shifted = {x: position.x - x, y: position.y - y};
  }

  const isInitialAxis = (s: PhysicalSide) =>
    isYAxis(s) === isYAxis(initialSide);

  function getCandidates() {
    const aligns: Align[] = [initialAlign];
    if (flipsAlign && initialAlign !== 'center') {
      aligns.push(initialAlign === 'start' ? 'end' : 'start');
    }
    const sides: PhysicalSide[] = [initialSide];
    if (flipsSide) {
      sides.push(OPPOSITE[initialSide]);
    }
    const candidates = sides.flatMap((s) => aligns.map((a) => [s, a] as const));

    if (flipsSide && fallbackAxisSide !== 'none') {
      const fallbackSides: PhysicalSide[] = isYAxis(initialSide)
        ? ['left', 'right']
        : ['top', 'bottom'];
      if ((fallbackAxisSide === 'start') === (rtl && isYAxis(initialSide))) {
        fallbackSides.reverse();
      }
      candidates.push(
        ...aligns.flatMap((a) => fallbackSides.map((s) => [s, a] as const)),
      );
    }

    return candidates;
  }

  type Attempt = [side: PhysicalSide, align: Align, overflow: number];
  let candidates: ReturnType<typeof getCandidates> | undefined;
  let candidateIndex = 0;
  // The best of the placements it moved on from.
  let bestFit: Attempt | undefined;
  let bestOverflow: Attempt | undefined;

  // Moves to the next placement when this one overflows. Returns whether it
  // moved.
  function flip() {
    const overflow = getOverflow(clip, true);
    const overflows: number[] = [];

    if (flipsSide) {
      overflows.push(overflow[side]);
    }

    if (flipsAlign) {
      const [start, end, length] = AXES[axis];
      const isStartAligned = align === (rtl && axis === 'x' ? 'end' : 'start');
      const alignEdge =
        isStartAligned !== anchor[length] > dimensions[length] ? end : start;
      overflows.push(overflow[alignEdge], overflow[OPPOSITE[alignEdge]]);
    }

    if (overflows.every((value) => value <= 0)) {
      return false;
    }

    // Keep the resized placement if it fits. Otherwise retry the requested
    // placement before scoring the alternatives at the new size.
    if (
      isSized &&
      candidateIndex === 0 &&
      (side !== initialSide || align !== initialAlign)
    ) {
      side = initialSide;
      align = initialAlign;
      return true;
    }

    // Prefer a placement that fits on its side, then the one that overflows the
    // least, with a bias to the vertical sides, as reading directions favor
    // greater width. The first one wins a tie.
    const total = overflows.reduce((sum, value) => sum + Math.max(value, 0), 0);
    let fit = bestFit;
    let least = bestOverflow;
    if (overflows[0] <= 0 && (!fit || overflows[1] < fit[2])) {
      fit = [side, align, overflows[1]];
    }
    if (
      (isInitialAxis(side) || isYAxis(side)) &&
      (!least || total < least[2])
    ) {
      least = [side, align, total];
    }

    candidates ||= getCandidates();
    let next: readonly [PhysicalSide, Align, ...unknown[]] | undefined =
      candidates[candidateIndex + 1];

    // Leave the requested axis only once every side on it overflows.
    if (
      next &&
      (!flipsAlign || isInitialAxis(next[0]) || !isInitialAxis(side) || !fit)
    ) {
      candidateIndex += 1;
      bestFit = fit;
      bestOverflow = least;
    } else {
      next = fit || least!;
    }

    const changed = side !== next[0] || align !== next[1];
    [side, align] = next;
    return changed;
  }

  // Sets the size variables. Returns whether they resized the floating element.
  function size() {
    const overflow = getOverflow(clip);
    const {style} = floating;

    const getAvailable = (sizeAxis: typeof axis) => {
      const [start, end, length] = AXES[sizeAxis];
      const current = dimensions[length];
      const available = current - overflow[start] - overflow[end];
      if (sizeAxis === axis && !shiftsAlign && align === 'center') {
        return current - 2 * Math.max(overflow[start], overflow[end]);
      }
      if (sizeAxis === axis ? shiftsAlign : crossShift) {
        return available;
      }
      let edge: PhysicalSide = side;
      if (sizeAxis === axis) {
        edge = align === (rtl && axis === 'x' ? 'start' : 'end') ? start : end;
      }
      return Math.min(current - overflow[edge], available);
    };

    // Snap to device pixels so the popup's visual width matches the anchor's.
    const snap = (start: number, length: number) =>
      (Math.round((start + length) * dpr) - Math.round(start * dpr)) / dpr;

    isSized = true;
    style.setProperty(
      '--available-width',
      `${Math.max(0, getAvailable('x'))}px`,
    );
    style.setProperty(
      '--available-height',
      `${Math.max(0, getAvailable('y'))}px`,
    );
    style.setProperty('--anchor-width', `${snap(anchor.x, anchor.width)}px`);
    style.setProperty('--anchor-height', `${snap(anchor.y, anchor.height)}px`);

    const {width, height} = getCssDimensions(floating);
    return width !== dimensions.width || height !== dimensions.height;
  }

  // Returns whether it moved an aligned popup so the arrow can reach a narrow
  // anchor.
  function placeArrow() {
    const length = AXES[axis][2];
    // Transform origin still needs the arrow position when no arrow is
    // rendered. A zero-sized arrow without padding cannot displace a narrow
    // anchor.
    const arrowSize = arrow ? getCssDimensions(arrow)[length] : 0;
    const clientSize =
      floating[axis === 'y' ? 'clientHeight' : 'clientWidth'] ||
      dimensions[length];
    const half = clientSize / 2 - arrowSize / 2;
    // Limit the padding so the arrow can still be centered.
    const min = Math.min(arrow ? arrowPadding : 0, half - 1);
    const center =
      half +
      anchor[axis] -
      position[axis] +
      anchor[length] / 2 -
      dimensions[length] / 2;
    arrowOffset = clamp(min, center, clientSize - arrowSize - min);
    centerOffset = center - arrowOffset;

    if (
      isRealigned ||
      align === 'center' ||
      !centerOffset ||
      anchor[length] / 2 - min - arrowSize / 2 >= 0
    ) {
      return false;
    }

    position[axis] += centerOffset;
    isRealigned = true;
    return true;
  }

  // https://floating-ui.com/docs/flip#combining-with-shift
  const shiftsFirst =
    shiftsSide || avoidAlign === 'shift' || initialAlign === 'center';

  measure();
  place();

  for (let restarts = 0; ; restarts += 1) {
    if (canShift && shiftsFirst) {
      shift();
    }
    if (
      (flipsSide || flipsAlign) &&
      !isRealigned &&
      restarts < MAX_RESTARTS &&
      flip()
    ) {
      place();
      continue;
    }
    if (canShift && !shiftsFirst) {
      shift();
    }
    if (size() && restarts < MAX_RESTARTS) {
      measure();
      // Placements scored for the old dimensions may no longer fit.
      candidateIndex = 0;
      bestFit = bestOverflow = undefined;
      place();
      continue;
    }
    // Shift constrains the realigned popup once more.
    if (!placeArrow()) {
      break;
    }
  }

  const x = Math.round(position.x * dpr) / dpr;
  const y = Math.round(position.y * dpr) / dpr;

  // An aligned arrowless popup grows from its aligned edge, until a shift
  // (beyond subpixel) breaks its alignment with the anchor. Otherwise it grows
  // from the arrow position.
  let crossOrigin: string;
  if (!arrow && align !== 'center' && Math.abs(shifted[axis]) <= 1) {
    crossOrigin = (align === 'start') === (rtl && axis === 'x') ? '100%' : '0%';
  } else {
    crossOrigin = `${
      arrowOffset +
      (arrow?.[axis === 'x' ? 'clientWidth' : 'clientHeight'] || 0) / 2
    }px`;
  }

  // Side axis: the anchor-facing edge, or the anchor's center when the popup
  // overlaps it.
  let sideOrigin = isBefore ? `calc(100% + ${distance}px)` : `${-distance}px`;
  if (crossShift && axis === 'x' && Math.abs(shifted.y) > distance) {
    sideOrigin = `${anchor.y + anchor.height / 2 - position.y}px`;
  }

  floating.style.setProperty(
    '--transform-origin',
    axis === 'x'
      ? `${crossOrigin} ${sideOrigin}`
      : `${sideOrigin} ${crossOrigin}`,
  );

  return {
    x,
    y,
    width: dimensions.width,
    height: dimensions.height,
    side,
    align,
    anchorHidden: visibility.some(([element, {left, top, width, height}]) => {
      const {clippers} = getAncestors(
        element,
        getComputedStyle(element).position,
      );
      // It can scroll the virtual anchor out of view, such as an editor's caret.
      if (
        isVirtual &&
        element === referenceElement &&
        isOverflowElement(element)
      ) {
        clippers.push(element);
      }
      const visible = getClip(element, clippers);
      // A point is visible at the edge, unlike an element without a size. A range
      // in hidden content is empty at the origin.
      const pointSize = isVirtual && (left || top) ? 1 : 0;
      return (
        visible.top >= top + (height || pointSize) ||
        visible.bottom <= top ||
        visible.left >= left + (width || pointSize) ||
        visible.right <= left
      );
    }),
    arrowX: axis === 'x' ? arrowOffset : undefined,
    arrowY: axis === 'y' ? arrowOffset : undefined,
    // Tolerates floating-point noise.
    arrowUncentered: Math.abs(centerOffset) > 0.01,
  };
}
