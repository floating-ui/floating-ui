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
export interface UseAnchorOptions extends Omit<AnchorOptions, 'arrow'> {
  /**
   * Whether to position and track the elements while they exist. For a
   * floating element that stays mounted, set it to `false` once it's hidden,
   * after any exit animation.
   * @default true
   */
  enabled?: boolean | undefined;
  /**
   * Elements to use instead of the ones passed to `refs`. Memoize a virtual
   * element: a new one restarts tracking.
   */
  elements?:
    | {
        reference?: ReferenceElement | null | undefined;
        floating?: HTMLElement | null | undefined;
        arrow?: Element | null | undefined;
      }
    | undefined;
  /**
   * Called with the exact coordinates each time they're computed. A new
   * function doesn't recompute the position.
   */
  onPosition?: ((position: PositionResult) => void) | undefined;
}

export interface UseAnchorReturn {
  refs: {
    setReference: (node: ReferenceElement | null) => void;
    setFloating: (node: HTMLElement | null) => void;
    setArrow: (node: Element | null) => void;
  };
  /**
   * The styles that don't depend on the position. The hook sets `translate`
   * and the `data-side`, `data-align` and `data-anchor-hidden` attributes on
   * the element itself.
   */
  floatingStyles: React.CSSProperties;
  /**
   * The side after avoiding collisions. Before the first position, the
   * requested one.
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
 */
export function useAnchor(options: UseAnchorOptions = {}): UseAnchorReturn {
  const {enabled = true, elements = {}, onPosition, ...rest} = options;
  const {positionMethod = 'absolute'} = rest;

  const [_reference, setReference] = React.useState<ReferenceElement | null>(
    null,
  );
  const [_floating, setFloating] = React.useState<HTMLElement | null>(null);
  const [_arrow, setArrow] = React.useState<Element | null>(null);

  const reference = elements.reference || _reference;
  const floating = elements.floating || _floating;
  const arrow = elements.arrow || _arrow;
  const isActive = !!(enabled && reference && floating);

  const [rendered, setRendered] = React.useState<Rendered>(() => ({
    side: getInitialSide(rest),
    align: rest.align || 'center',
    anchorHidden: false,
    arrowUncentered: false,
  }));
  const renderedRef = React.useRef(rendered);

  const anchorOptions = {...rest, arrow};
  const latest = {anchorOptions, onPosition};
  const latestRef = React.useRef(latest);
  useInsertionEffect(() => {
    latestRef.current = latest;
  });
  // Set while the elements are tracked.
  const anchorRef = React.useRef<AnchorReturn | null>(null);
  const currentOptionsRef = React.useRef<typeof anchorOptions | null>(null);
  const isInEffectRef = React.useRef(false);

  const handlePosition = React.useCallback(
    (position: PositionResult) => {
      const {side, align, anchorHidden, arrowUncentered} = position;
      const next = {side, align, anchorHidden, arrowUncentered};
      if (!isEqual(renderedRef.current, next)) {
        renderedRef.current = next;
        if (isInEffectRef.current) {
          setRendered(next);
        } else {
          // Rendered in the same frame as the coordinates.
          ReactDOM.flushSync(() => setRendered(next));
        }
      }

      latestRef.current.onPosition?.(position);
    },
    [latestRef],
  );

  useLayoutEffect(() => {
    if (
      anchorRef.current &&
      !isEqual(currentOptionsRef.current, anchorOptions)
    ) {
      currentOptionsRef.current = anchorOptions;
      isInEffectRef.current = true;
      anchorRef.current.setOptions({
        ...anchorOptions,
        onPosition: handlePosition,
      });
      isInEffectRef.current = false;
    }
  });

  useLayoutEffect(() => {
    if (!isActive) {
      return;
    }

    const options = latestRef.current.anchorOptions;
    currentOptionsRef.current = options;
    isInEffectRef.current = true;
    const instance = anchor(reference!, floating!, {
      ...options,
      onPosition: handlePosition,
    });
    isInEffectRef.current = false;
    anchorRef.current = instance;

    return () => {
      instance.stop();
      anchorRef.current = null;
    };
  }, [isActive, reference, floating, handlePosition, latestRef]);

  // Deferred, so that it can be called in effects, where `flushSync` can't.
  const update = React.useCallback(() => {
    queueMicrotask(() => anchorRef.current?.update());
  }, []);

  const refs = React.useMemo(() => ({setReference, setFloating, setArrow}), []);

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
    () => ({...rendered, refs, floatingStyles, update}),
    [rendered, refs, floatingStyles, update],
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
