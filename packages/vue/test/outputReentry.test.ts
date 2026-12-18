import {expect, test} from 'vitest';
import {effectScope, ref, shallowRef, watch} from 'vue';
import {useFloating} from '../src';

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const outputs = ['x', 'y', 'strategy', 'placement', 'middlewareData'] as const;
const actions = [
  'none',
  'update',
  'close',
  'stop',
  'placement',
  'replace',
] as const;

test.each(
  outputs.flatMap((output) => actions.map((action) => ({output, action}))),
)(
  'synchronous $output consumer: $action stops subsequent obsolete writes',
  async ({output, action}) => {
    const owner = effectScope();
    const consumer = effectScope();
    const reference = shallowRef<HTMLElement | null>(null);
    const floating = shallowRef<HTMLElement | null>(null);
    const open = ref(true);
    const placement = ref<'bottom' | 'top'>('bottom');
    const strategy = ref<'absolute' | 'fixed'>('absolute');
    const pending: Array<() => void> = [];
    const api = owner.run(() =>
      useFloating(reference, floating, {
        open,
        placement,
        strategy,
        middleware: [
          {
            name: 'defer',
            async fn() {
              const index = pending.length;
              await new Promise<void>((resolve) => pending.push(resolve));
              return {x: 100 + index, y: 200 + index, data: {index}};
            },
          },
        ],
      }),
    )!;
    const snapshot = () => ({
      x: api.x.value,
      y: api.y.value,
      strategy: api.strategy.value,
      placement: api.placement.value,
      middlewareData: api.middlewareData.value,
      isPositioned: api.isPositioned.value,
    });
    let calls = 0;
    try {
      // Ensure every output really changes, including strategy and placement.
      strategy.value = 'fixed';
      placement.value = 'top';
      reference.value = document.createElement('button');
      floating.value = document.createElement('div');
      for (let i = 0; i < 40 && !pending.length; i++) await flush();
      expect(pending).toHaveLength(1);
      consumer.run(() =>
        watch(
          api[output],
          () => {
            calls++;
            if (action === 'update') api.update();
            if (action === 'close') open.value = false;
            if (action === 'stop') owner.stop();
            if (action === 'placement') placement.value = 'bottom';
            if (action === 'replace')
              floating.value = document.createElement('div');
          },
          {flush: 'sync', once: true},
        ),
      );
      pending[0]();
      await flush();
      // Inspect before draining the new generation so it cannot hide stale writes.
      const observed = snapshot();
      console.log('OUTPUT_REENTRY', output, action, JSON.stringify(observed));
      expect(calls).toBe(1);
      const initial = {
        x: 0,
        y: 0,
        strategy: 'absolute',
        placement: 'bottom',
        middlewareData: {},
        isPositioned: false,
      };
      const complete = {
        x: 100,
        y: 200,
        strategy: 'fixed',
        placement: 'top',
        middlewareData: {defer: {index: 0}},
        isPositioned: true,
      };
      const expected =
        action === 'none' || action === 'update'
          ? complete
          : Object.fromEntries(
              Object.entries(initial).map(([key, value], index) => [
                key,
                index <= outputs.indexOf(output)
                  ? complete[key as keyof typeof complete]
                  : value,
              ]),
            );
      expect(observed).toEqual(expected);
    } finally {
      consumer.stop();
      owner.stop();
      // All started computations are released even when an assertion fails.
      for (const release of pending) release();
      await flush();
    }
  },
);
