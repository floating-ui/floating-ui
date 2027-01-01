import type {ReferenceElement} from '../types';
import {computePosition} from './computePosition';
import {trackPosition} from './trackPosition';
import type {AnchorOptions, AnchorReturn, PositionResult} from './types';

/**
 * Positions the floating element next to its anchor, and keeps it there until
 * it's stopped.
 */
export function anchor(
  reference: ReferenceElement,
  floating: HTMLElement,
  options: AnchorOptions = {},
): AnchorReturn {
  const {style} = floating;
  let isStopped = false;
  let lazyPosition: PositionResult | undefined;

  function update() {
    if (isStopped) {
      return;
    }

    const arrow = options.arrow as HTMLElement | null | undefined;
    style.position = options.positionMethod || 'absolute';
    // An arrow in the flow would add to the measured size.
    if (arrow) {
      arrow.style.position = 'absolute';
    }

    const position = computePosition(
      reference,
      floating,
      lazyPosition
        ? {...options, side: lazyPosition.side, align: lazyPosition.align}
        : options,
    );
    lazyPosition = options.lazyFlip ? position : undefined;

    if (options.applyPosition) {
      options.applyPosition(position);
    } else {
      const {x, y, side, align, anchorHidden, arrowX, arrowY} = position;

      // Unlike `transform`, leaves room for the element's own transform.
      style.translate = `${x}px ${y}px`;
      floating.setAttribute('data-side', side);
      floating.setAttribute('data-align', align);
      floating.toggleAttribute('data-anchor-hidden', anchorHidden);

      if (arrow) {
        arrow.style.left = arrowX == null ? '' : `${arrowX}px`;
        arrow.style.top = arrowY == null ? '' : `${arrowY}px`;
      }
    }

    options.onPosition?.(position);
  }

  const track = () =>
    trackPosition(reference, floating, update, options.trackAnchor);

  if (!options.applyPosition) {
    // Undoes the browser's own placement of popovers and dialogs too.
    style.inset = '0 auto auto 0';
    style.margin = '0';
  }

  // Styles that use them are measured before their first values are known. The
  // ones from an earlier call could pick the wrong side.
  style.setProperty('--available-width', '100vw');
  style.setProperty('--available-height', '100vh');

  update();
  let stopTracking = track();

  return {
    update,
    setOptions(nextOptions) {
      const {trackAnchor = true, side, align} = options;
      if (side !== nextOptions.side || align !== nextOptions.align) {
        lazyPosition = undefined;
      }
      options = nextOptions;
      update();

      if (!isStopped && trackAnchor !== (options.trackAnchor ?? true)) {
        stopTracking();
        stopTracking = track();
      }
    },
    stop() {
      isStopped = true;
      stopTracking();
    },
  };
}
