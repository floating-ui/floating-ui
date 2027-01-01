import {
  anchor,
  type Align,
  type AnchorOptions,
  type AnchorReturn,
  type PhysicalSide,
  type PositionResult,
  type ReferenceElement,
} from '@floating-ui/dom/anchor';
import * as React from 'react';
import * as ReactDOM from 'react-dom';

import {useInsertionEffect, useLayoutEffect} from '../utils/effects';
import {isEqual} from './isEqual';

/**
 * Objects and arrays are compared by value, so they can be inline. A new
 * `sideOffset`, `alignOffset` or `getAnchorRect` function recomputes the
 * position, as it can return something else. Memoize it to avoid that.
 */
export interface UseAnchorOptions extends AnchorOptions {
  /**
   * Whether to position and track the elements while they exist. For a
   * floating element that stays mounted, set it to `false` once it's hidden,
   * after any exit animation.
   * @default true
   */
  enabled?: boolean | undefined;
  /**
   * Places the floating element and its arrow yourself, before the hook
   * renders. Don't use `initialStyles` with it. A new function doesn't
   * recompute the position.
   */
  applyPosition?: ((position: PositionResult) => void) | undefined;
  /**
   * Called each time the position is computed, unless a render computed the same
   * one again. A new function doesn't recompute it.
   */
  onPosition?: ((position: PositionResult) => void) | undefined;
}

export interface UseAnchorReturn {
  /**
   * The styles to render until the first position. They never have the
   * coordinates, and can stay on afterwards: the hook sets `translate` and the
   * `data-side`, `data-align` and `data-anchor-hidden` attributes itself.
   */
  initialStyles: React.CSSProperties;
  /**
   * The side after avoiding collisions. Before the first position, logical
   * sides assume LTR. While closed, the last side is kept.
   */
  side: PhysicalSide;
  align: Align;
  anchorHidden: boolean;
  arrowUncentered: boolean;
  /**
   * Repositions in a microtask. Only needed when something moves that can't be
   * tracked, such as a virtual element.
   */
  update: () => void;
}

type Rendered = Pick<
  UseAnchorReturn,
  'side' | 'align' | 'anchorHidden' | 'arrowUncentered'
>;

// They never change, so React doesn't overwrite the values that positioning
// sets.
const INITIAL_STYLES = {
  // In view, so that focusing it before its first position doesn't scroll.
  position: 'fixed',
  inset: '0 auto auto 0',
  margin: 0,
  // For server rendering.
  '--available-width': '100vw',
  '--available-height': '100vh',
} as React.CSSProperties;

/**
 * Positions a floating element next to its anchor and keeps it there, without
 * rendering when only its coordinates change.
 *
 * Keep the elements in state, as setting a ref object doesn't render. Memoize a
 * virtual element: a new one restarts tracking.
 */
export function useAnchor(
  reference: ReferenceElement | null | undefined,
  floating: HTMLElement | null | undefined,
  options: UseAnchorOptions = {},
): UseAnchorReturn {
  const {enabled = true, onPosition, ...anchorOptions} = options;
  const {applyPosition, collisionBoundary, collisionPadding} = anchorOptions;
  const isActive = !!(enabled && reference && floating);

  // `null` until the first position.
  const [rendered, setRendered] = React.useState<Rendered | null>(null);
  const renderedRef = React.useRef(rendered);

  const optionsRef = React.useRef(options);
  useInsertionEffect(() => {
    optionsRef.current = options;
  });
  // Compare whether custom placement is enabled, independently of callback identity.
  const apply = React.useCallback((position: PositionResult) => {
    optionsRef.current.applyPosition?.(position);
  }, []);
  anchorOptions.applyPosition = applyPosition && apply;

  // Snapshot the values for comparison, including getters and mutable DOMRects.
  if (
    collisionBoundary &&
    typeof collisionBoundary === 'object' &&
    'width' in collisionBoundary &&
    !('nodeType' in collisionBoundary)
  ) {
    const {x, y, width, height} = collisionBoundary;
    anchorOptions.collisionBoundary = {x, y, width, height};
  }

  if (typeof collisionPadding === 'object') {
    const {top, right, bottom, left} = collisionPadding;
    anchorOptions.collisionPadding = {top, right, bottom, left};
  }

  // Set while the elements are tracked.
  const anchorRef = React.useRef<AnchorReturn | null>(null);
  const currentOptionsRef = React.useRef<typeof anchorOptions | null>(null);
  const isInEffectRef = React.useRef(false);
  const positionRef = React.useRef<PositionResult | null>(null);

  function render(next: Rendered) {
    if (!isEqual(renderedRef.current, next)) {
      renderedRef.current = next;
      if (isInEffectRef.current) {
        setRendered(next);
      } else {
        // Rendered in the same frame as the coordinates.
        ReactDOM.flushSync(() => setRendered(next));
      }
    }
  }

  function handlePosition(position: PositionResult) {
    // Otherwise, setting state in `onPosition` would render forever when a new
    // function in the options recomputes the position each time.
    const isRepeated =
      isInEffectRef.current && isEqual(positionRef.current, position);
    // The call that rendered still has to report a repeated one.
    if (!isRepeated) {
      positionRef.current = position;
    }
    const {side, align, anchorHidden, arrowUncentered} = position;
    render({side, align, anchorHidden, arrowUncentered});

    // The render can position again, or stop tracking.
    if (!isRepeated && positionRef.current === position) {
      optionsRef.current.onPosition?.(position);
    }
  }

  useLayoutEffect(() => {
    if (!isActive) {
      // Reset while it's closed: an effect of the render that opens it runs
      // before the new position renders, and could close it again.
      isInEffectRef.current = true;
      if (renderedRef.current) {
        render({
          ...renderedRef.current,
          anchorHidden: false,
          arrowUncentered: false,
        });
        // Old coordinates could overflow the page when it opens again, which
        // makes mobile browsers zoom out. One that only lost its anchor can still
        // be visible, so it stays.
        if (!enabled && floating) {
          floating.style.position = 'fixed';
          if (!currentOptionsRef.current?.applyPosition) {
            floating.style.translate = '';
          }
        }
      }
      isInEffectRef.current = false;
      return;
    }

    return () => {
      anchorRef.current?.stop();
      anchorRef.current = null;
      positionRef.current = null;
    };
  }, [isActive, enabled, reference, floating]);

  // After the effect above, which stops tracking the previous elements.
  useLayoutEffect(() => {
    const instance = anchorRef.current;
    if (
      !isActive ||
      (instance && isEqual(currentOptionsRef.current, anchorOptions))
    ) {
      return;
    }

    const nextOptions: AnchorOptions = {
      ...anchorOptions,
      onPosition: handlePosition,
      // Equal replacements skip setOptions, but updates need the live values.
      get collisionBoundary() {
        return optionsRef.current.collisionBoundary;
      },
      get collisionPadding() {
        return optionsRef.current.collisionPadding;
      },
    };
    currentOptionsRef.current = anchorOptions;
    isInEffectRef.current = true;
    if (instance) {
      instance.setOptions(nextOptions);
    } else {
      anchorRef.current = anchor(reference!, floating!, nextOptions);
    }
    isInEffectRef.current = false;
  });

  // Deferred, so that it can be called in effects, where `flushSync` can't.
  const update = React.useCallback(() => {
    queueMicrotask(() => anchorRef.current?.update());
  }, []);

  const {
    side,
    align,
    anchorHidden = false,
    arrowUncentered = false,
  }: Partial<Rendered> = rendered || {
    side: getInitialSide(anchorOptions),
    align: anchorOptions.align || 'center',
  };

  return React.useMemo(
    () => ({
      side: side!,
      align: align!,
      anchorHidden,
      arrowUncentered,
      initialStyles: INITIAL_STYLES,
      update,
    }),
    [side, align, anchorHidden, arrowUncentered, update],
  );
}

function getInitialSide({
  side = 'bottom',
}: Pick<UseAnchorOptions, 'side'>): PhysicalSide {
  if (side === 'inline-start' || side === 'inline-end') {
    return side === 'inline-end' ? 'right' : 'left';
  }
  return side;
}
