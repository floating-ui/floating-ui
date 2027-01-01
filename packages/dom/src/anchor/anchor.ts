import {isRTL} from '../platform/isRTL';
import type {ReferenceElement} from '../types';
import {computePosition} from './computePosition';
import {trackPosition} from './trackPosition';
import type {AnchorOptions, AnchorReturn, PositionResult} from './types';

// stop() leaves the default styles on the element. Remember which arrow to
// clear if a new instance takes over with custom placement.
const defaultArrows = new WeakMap<HTMLElement, HTMLElement | null>();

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
  let previous: PositionResult | undefined;
  let previousRTL: boolean | undefined;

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

    const rtl = isRTL(floating);
    const position = computePosition(
      reference,
      floating,
      previous && previousRTL === rtl
        ? {...options, side: previous.side, align: previous.align}
        : options,
      rtl,
    );
    previous = options.keepPlacement ? position : undefined;
    previousRTL = rtl;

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

  function syncPlacement(initial = false) {
    const arrow = defaultArrows.get(floating);
    if (!options.applyPosition) {
      // Undoes the browser's own placement of popovers and dialogs too.
      if (initial || arrow === undefined) {
        style.inset = '0 auto auto 0';
        style.margin = '0';
      }
      defaultArrows.set(floating, (options.arrow as HTMLElement) || null);
    } else if (arrow !== undefined) {
      // Don't add the old translation to the new insets.
      style.translate = style.inset = style.margin = '';
      floating.removeAttribute('data-side');
      floating.removeAttribute('data-align');
      floating.removeAttribute('data-anchor-hidden');
      if (arrow) {
        arrow.style.left = arrow.style.top = '';
      }
      defaultArrows.delete(floating);
    }
  }

  syncPlacement(true);

  // Styles that use them are measured before their first values are known. The
  // ones from an earlier call could pick the wrong side.
  style.setProperty('--available-width', '100vw');
  style.setProperty('--available-height', '100vh');

  update();
  let stopTracking = track();

  return {
    update,
    setOptions(nextOptions) {
      if (isStopped) {
        return;
      }
      const {trackAnchor = true, side, align, collisionAvoidance} = options;
      const next = nextOptions.collisionAvoidance;
      if (
        !nextOptions.keepPlacement ||
        side !== nextOptions.side ||
        align !== nextOptions.align ||
        collisionAvoidance?.side !== next?.side ||
        collisionAvoidance?.align !== next?.align ||
        collisionAvoidance?.fallbackAxisSide !== next?.fallbackAxisSide
      ) {
        previous = undefined;
      }
      options = nextOptions;
      syncPlacement();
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
