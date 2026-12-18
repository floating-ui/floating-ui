import type {
  ComputePositionReturn,
  FloatingElement,
  ReferenceElement,
} from '@floating-ui/dom';
import {computePosition} from '@floating-ui/dom';
import type {Ref} from 'vue';
import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  shallowReactive,
  shallowReadonly,
  toRef,
  toValue,
  watch,
} from 'vue';

import type {
  MaybeElement,
  UseFloatingOptions,
  UseFloatingReturn,
} from './types';
import {getDPR} from './utils/getDPR';
import {roundByDPR} from './utils/roundByDPR';
import {unwrapElement} from './utils/unwrapElement';

/**
 * Computes the `x` and `y` coordinates that will place the floating element next to a reference element when it is given a certain CSS positioning strategy.
 * @param reference The reference template ref.
 * @param floating The floating template ref.
 * @param options The floating options.
 * @see https://floating-ui.com/docs/vue
 */
export function useFloating<T extends ReferenceElement = ReferenceElement>(
  reference: Readonly<Ref<MaybeElement<T>>>,
  floating: Readonly<Ref<MaybeElement<FloatingElement>>>,
  options: UseFloatingOptions<T> = {},
): UseFloatingReturn {
  const whileElementsMountedOption = options.whileElementsMounted;
  const openOption = computed(() => toValue(options.open) ?? true);
  const middlewareOption = computed(() => toValue(options.middleware));
  const placementOption = computed(
    () => toValue(options.placement) ?? 'bottom',
  );
  const strategyOption = computed(
    () => toValue(options.strategy) ?? 'absolute',
  );
  const transformOption = computed(() => toValue(options.transform) ?? true);
  const referenceElement = computed(() => unwrapElement(reference.value));
  const floatingElement = computed(() => unwrapElement(floating.value));

  let position: ComputePositionReturn = {
    x: 0,
    y: 0,
    strategy: strategyOption.value,
    placement: placementOption.value,
    middlewareData: {},
  };
  const fields = shallowReactive(position);

  function positionRef<K extends keyof ComputePositionReturn>(key: K) {
    // A bare getter ref throws when assigned to in strict mode.
    return shallowReadonly(
      toRef(() => {
        // Track only this field to avoid loops when middleware reads placement.
        // Reflect.get keeps minifiers from dropping the reactive read.
        Reflect.get(fields, key);
        return position[key];
      }),
    );
  }

  const x = positionRef('x');
  const y = positionRef('y');
  const strategy = positionRef('strategy');
  const isPositioned = ref(false);
  const floatingStyles = computed(() => {
    const initialStyles = {
      position: strategy.value,
      left: '0',
      top: '0',
    };

    if (!floatingElement.value) {
      return initialStyles;
    }

    const xVal = roundByDPR(floatingElement.value, x.value);
    const yVal = roundByDPR(floatingElement.value, y.value);

    if (transformOption.value) {
      return {
        ...initialStyles,
        transform: `translate(${xVal}px, ${yVal}px)`,
        ...(getDPR(floatingElement.value) >= 1.5 && {willChange: 'transform'}),
      };
    }

    return {
      position: strategy.value,
      left: `${xVal}px`,
      top: `${yVal}px`,
    };
  });

  let disposed = false;
  let attachment = 0;
  let generation = 0;
  let requestId = 0;
  let lastAppliedId = 0;
  let whileElementsMountedCleanup: (() => void) | undefined;

  function update() {
    if (
      disposed ||
      referenceElement.value == null ||
      floatingElement.value == null
    ) {
      return;
    }

    const currentGeneration = generation;
    const id = ++requestId;
    const open = openOption.value;

    computePosition(referenceElement.value, floatingElement.value, {
      middleware: middlewareOption.value,
      placement: placementOption.value,
      strategy: strategyOption.value,
    }).then((result) => {
      // Starting another geometry update must not starve valid completions.
      // Only a changed configuration/lifecycle or a newer applied result
      // makes this result obsolete.
      if (currentGeneration !== generation || id <= lastAppliedId) {
        return;
      }
      lastAppliedId = id;

      // Publish the whole position before notifying synchronous watchers.
      position = result;

      // Invalidate floatingStyles before a placement watcher can read it.
      fields.x = result.x;
      fields.y = result.y;
      fields.strategy = result.strategy;
      fields.placement = result.placement;
      fields.middlewareData = result.middlewareData;

      // A watcher may have invalidated the result or disposed the scope.
      if (currentGeneration !== generation) {
        return;
      }

      /**
       * The floating element's position may be recomputed while it's closed
       * but still mounted (such as when transitioning out). To ensure
       * `isPositioned` will be `false` initially on the next open, avoid
       * setting it to `true` when `open === false` (must be specified).
       */
      isPositioned.value = open !== false;
    });
  }

  function cleanup() {
    // Invalidate before calling user cleanup, which may reenter the adapter.
    generation++;
    const cleanup = whileElementsMountedCleanup;
    whileElementsMountedCleanup = undefined;
    cleanup?.();
  }

  function attach() {
    const currentAttachment = ++attachment;
    cleanup();

    if (disposed || currentAttachment !== attachment) {
      return;
    }

    if (whileElementsMountedOption === undefined) {
      update();
      return;
    }

    if (referenceElement.value != null && floatingElement.value != null) {
      const cleanup = whileElementsMountedOption(
        referenceElement.value,
        floatingElement.value,
        update,
      );
      // The callback may dispose the owner or synchronously attach another pair
      // before returning its cleanup.
      if (disposed || currentAttachment !== attachment) {
        cleanup();
      } else {
        whileElementsMountedCleanup = cleanup;
      }
      return;
    }
  }

  function reset() {
    isPositioned.value = false;
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true;
      cleanup();
    });
  }

  watch(openOption, reset, {flush: 'sync'});
  watch(
    [middlewareOption, placementOption, strategyOption, openOption],
    () => {
      generation++;
      update();
    },
    {
      flush: 'sync',
    },
  );
  watch([referenceElement, floatingElement], attach, {
    flush: 'sync',
    immediate: true,
  });

  return {
    x,
    y,
    strategy,
    placement: positionRef('placement'),
    middlewareData: positionRef('middlewareData'),
    isPositioned: shallowReadonly(isPositioned),
    floatingStyles,
    update,
  };
}
