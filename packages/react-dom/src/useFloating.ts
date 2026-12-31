// `instance` and its `refs` and `update` are stable, and the config effect has
// to run on every commit.
/* eslint-disable react-hooks/exhaustive-deps */
import {computePosition} from '@floating-ui/dom';
import * as React from 'react';
import * as ReactDOM from 'react-dom';

import type {
  ReferenceType,
  UseFloatingData,
  UseFloatingOptions,
  UseFloatingReturn,
} from './types';
import {deepEqual} from './utils/deepEqual';

const SafeReact = {...React} as typeof React;

// React <19 warns about layout effects on the server.
const useLayoutEffect =
  typeof document === 'undefined' ? () => {} : React.useLayoutEffect;

// Insertion effects run before any layout effect in the commit, including
// children's, so they never read the previous render's value. React <18 has
// none, so write during render instead: a render that suspends can briefly
// publish uncommitted values, but the next render overwrites them.
const useInsertionEffect =
  SafeReact.useInsertionEffect || ((fn: () => void) => fn());

interface Instance<RT extends ReferenceType> {
  options: UseFloatingOptions;
  /** The last computed data, which can be ahead of the rendered data. */
  data: UseFloatingData;
  /** The config and arrow elements of the previous commit. */
  applied?: Array<unknown> | null;
  mount: () => () => void;
  refs: UseFloatingReturn<RT>['refs'];
  update: () => void;
}

// Keep the long-lived update and cleanup functions outside the render scope
// so they don't retain the initial middleware and its DOM elements.
function createInstance<RT extends ReferenceType>(
  options: UseFloatingOptions,
  data: UseFloatingData,
  setData: (value: UseFloatingData) => void,
  setReference: (node: RT | null) => void,
  setFloating: (node: HTMLElement | null) => void,
): Instance<RT> {
  function createSetter<T>(
    ref: React.MutableRefObject<T | null>,
    setState: (node: T | null) => void,
  ) {
    return (node: T | null) => {
      if (node !== ref.current) {
        ref.current = node;
        setState(node);
      }
    };
  }

  const referenceRef: React.MutableRefObject<RT | null> = {current: null};
  const floatingRef: React.MutableRefObject<HTMLElement | null> = {
    current: null,
  };

  let mounted = false;
  let lastUpdateId = 0;
  let lastResolvedId = 0;

  const instance: Instance<RT> = {
    options,
    data,
    refs: {
      reference: referenceRef,
      floating: floatingRef,
      setReference: createSetter(referenceRef, setReference),
      setFloating: createSetter(floatingRef, setFloating),
    },
    mount() {
      mounted = true;
      return () => {
        mounted = false;
      };
    },
    update() {
      if (referenceRef.current && floatingRef.current) {
        const updateId = ++lastUpdateId;
        computePosition(
          referenceRef.current,
          floatingRef.current,
          instance.options,
        ).then((data) => {
          // Async middleware can finish out of order. A pending update should
          // still allow progress, but a newer result must never be
          // overwritten.
          if (!mounted || updateId < lastResolvedId) {
            return;
          }
          lastResolvedId = updateId;

          const fullData = {
            ...data,
            // The floating element's position may be recomputed while it's
            // closed but still mounted (such as when transitioning out). To
            // ensure `isPositioned` will be `false` initially on the next
            // open, avoid setting it to `true` when `open === false` (must be
            // specified).
            isPositioned: instance.options.open !== false,
          };
          if (!deepEqual(instance.data, fullData)) {
            instance.data = fullData;
            ReactDOM.flushSync(() => setData(fullData));
          }
        });
      }
    },
  };

  return instance;
}

/**
 * Provides data to position a floating element.
 * @see https://floating-ui.com/docs/useFloating
 */
export function useFloating<RT extends ReferenceType = ReferenceType>(
  options: UseFloatingOptions = {},
): UseFloatingReturn<RT> {
  const {
    placement = 'bottom',
    strategy = 'absolute',
    middleware = [],
    platform,
    elements: {reference: externalReference, floating: externalFloating} = {},
    transform = true,
    whileElementsMounted,
    open,
  } = options;

  const [data, setData] = React.useState<UseFloatingData>({
    x: 0,
    y: 0,
    strategy,
    placement,
    middlewareData: {},
    isPositioned: false,
  });
  const [_reference, _setReference] = React.useState<RT | null>(null);
  const [_floating, _setFloating] = React.useState<HTMLElement | null>(null);

  const reference = (externalReference || _reference) as RT | null;
  const floating = externalFloating || _floating;

  const positionOptions = {placement, strategy, middleware, platform, open};
  const [instance] = React.useState(() =>
    createInstance<RT>(
      positionOptions,
      data,
      setData,
      _setReference,
      _setFloating,
    ),
  );

  const {refs, update} = instance;

  useInsertionEffect(() => {
    instance.options = positionOptions;
    // External elements don't call the ref setters when removed. Clear them
    // before callback refs attach and child layout effects can call update().
    if (!reference) refs.reference.current = null;
    if (!floating) refs.floating.current = null;
  });

  useLayoutEffect(instance.mount, [instance]);

  useLayoutEffect(() => {
    if (reference) refs.reference.current = reference;
    if (floating) refs.floating.current = floating;
    // This setup computes with the latest config, so the effect below, which
    // runs in the same commit, must not compute again.
    instance.applied = null;

    if (reference && floating) {
      if (whileElementsMounted) {
        return (whileElementsMounted as any)(reference, floating, update);
      }

      update();
    }
  }, [reference, floating, !whileElementsMounted]);

  // `update` reads the config from the instance so that changing it doesn't
  // recreate `whileElementsMounted`. Recreating `autoUpdate` during a
  // ResizeObserver delivery (e.g. a placement change after a flip) is reported
  // as a loop.
  useLayoutEffect(() => {
    if (open === false && instance.data.isPositioned) {
      setData((instance.data = {...instance.data, isPositioned: false}));
    }

    const config = [
      placement,
      strategy,
      middleware,
      // React has already updated the refs of the previous config, so an arrow
      // that was removed can only be detected from the element it had.
      middleware?.map((item: any) => item?.options?.[0]?.element?.current),
    ];
    if (
      reference &&
      floating &&
      instance.applied &&
      !deepEqual(instance.applied, config)
    ) {
      update();
    }
    instance.applied = config;
  });

  const elements = React.useMemo(
    () => ({reference, floating}),
    [reference, floating],
  );

  const floatingStyles = React.useMemo(() => {
    const styles: React.CSSProperties = {
      position: strategy,
      left: 0,
      top: 0,
    };

    if (floating) {
      const dpr = floating.ownerDocument.defaultView?.devicePixelRatio || 1;
      const x = Math.round(data.x * dpr) / dpr;
      const y = Math.round(data.y * dpr) / dpr;

      if (transform) {
        styles.transform = `translate(${x}px, ${y}px)`;
        if (dpr >= 1.5) styles.willChange = 'transform';
      } else {
        styles.left = x;
        styles.top = y;
      }
    }

    return styles;
  }, [strategy, transform, floating, data.x, data.y]);

  return React.useMemo(
    () => ({...data, update, refs, elements, floatingStyles}),
    [data, elements, floatingStyles],
  );
}
