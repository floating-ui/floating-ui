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
   * Called each time the position is computed, unless a render computed the same
   * one again. A new function doesn't recompute it.
   */
  onPosition?: ((position: PositionResult) => void) | undefined;
}

export interface UseAnchorReturn {
  /**
   * The styles that don't depend on the position. The hook sets `translate`
   * and the `data-side`, `data-align` and `data-anchor-hidden` attributes on
   * the element itself.
   */
  floatingStyles: React.CSSProperties;
  /**
   * The side after avoiding collisions. The requested one before the first
   * position, and the last one while closed.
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
  const {positionMethod = 'absolute'} = anchorOptions;
  const isActive = !!(enabled && reference && floating);

  const [rendered, setRendered] = React.useState<Rendered>(() => ({
    side: getInitialSide(anchorOptions),
    align: anchorOptions.align || 'center',
    anchorHidden: false,
    arrowUncentered: false,
  }));
  const renderedRef = React.useRef(rendered);

  const onPositionRef = React.useRef(onPosition);
  useInsertionEffect(() => {
    onPositionRef.current = onPosition;
  });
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
    positionRef.current = position;
    const {side, align, anchorHidden, arrowUncentered} = position;
    render({side, align, anchorHidden, arrowUncentered});

    // The render can position again, or stop tracking.
    if (!isRepeated && positionRef.current === position) {
      onPositionRef.current?.(position);
    }
  }

  useLayoutEffect(() => {
    if (!isActive) {
      // Reset while it's closed: an effect of the render that opens it runs
      // before the new position renders, and could close it again.
      isInEffectRef.current = true;
      render({
        ...renderedRef.current,
        anchorHidden: false,
        arrowUncentered: false,
      });
      isInEffectRef.current = false;
      return;
    }

    return () => {
      anchorRef.current?.stop();
      anchorRef.current = null;
      positionRef.current = null;
    };
  }, [isActive, reference, floating]);

  // After the effect above, which stops tracking the previous elements.
  useLayoutEffect(() => {
    const instance = anchorRef.current;
    if (
      !isActive ||
      (instance && isEqual(currentOptionsRef.current, anchorOptions))
    ) {
      return;
    }

    const nextOptions = {...anchorOptions, onPosition: handlePosition};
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

  const floatingStyles = React.useMemo(
    () =>
      ({
        position: positionMethod,
        inset: '0 auto auto 0',
        margin: 0,
        // For server rendering. They never change, so React doesn't overwrite
        // the values that positioning sets.
        '--available-width': '100vw',
        '--available-height': '100vh',
      }) as React.CSSProperties,
    [positionMethod],
  );

  return React.useMemo(
    () => ({...rendered, floatingStyles, update}),
    [rendered, floatingStyles, update],
  );
}

function getInitialSide({
  side = 'bottom',
  direction,
}: Pick<UseAnchorOptions, 'side' | 'direction'>): PhysicalSide {
  if (side === 'inline-start' || side === 'inline-end') {
    return (side === 'inline-end') === (direction !== 'rtl') ? 'right' : 'left';
  }
  return side;
}
