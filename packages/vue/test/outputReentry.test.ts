import {expect, test, vi} from 'vitest';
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
  'synchronous $output watcher sees a complete position on $action',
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
    const observed: ReturnType<typeof snapshot>[] = [];
    try {
      // Ensure every output really changes, including strategy and placement.
      strategy.value = 'fixed';
      placement.value = 'top';
      reference.value = document.createElement('button');
      floating.value = document.createElement('div');
      for (let i = 0; i < 40 && !pending.length; i++) await flush();
      expect(pending).toHaveLength(1);
      // Prime every output so the watcher would catch a cached, stale value.
      expect(snapshot()).toEqual({
        x: 0,
        y: 0,
        strategy: 'absolute',
        placement: 'bottom',
        middlewareData: {},
        isPositioned: false,
      });
      consumer.run(() =>
        watch(
          api[output],
          () => {
            observed.push(snapshot());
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
      const position = {
        x: 100,
        y: 200,
        strategy: 'fixed',
        placement: 'top',
        middlewareData: {defer: {index: 0}},
        isPositioned: false,
      };
      expect(observed).toEqual([position]);
      // A watcher may invalidate the result before isPositioned can be set.
      expect(snapshot()).toEqual({
        ...position,
        isPositioned: action === 'none' || action === 'update',
      });
    } finally {
      consumer.stop();
      owner.stop();
      // All started computations are released even when an assertion fails.
      for (const release of pending) release();
      await flush();
    }
  },
);

test('assigning to a returned ref is ignored instead of throwing', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const api = useFloating(ref(null), ref(null));

  for (const key of [
    'x',
    'y',
    'strategy',
    'placement',
    'middlewareData',
    'isPositioned',
  ] as const) {
    const output = api[key] as {value: unknown};
    const value = output.value;
    expect(() => {
      output.value = null;
    }).not.toThrow();
    expect(output.value).toBe(value);
  }

  warn.mockRestore();
});

test('a sync placement watcher sees the new strategy at unchanged coordinates', async () => {
  const owner = effectScope();
  const strategy = ref<'absolute' | 'fixed'>('absolute');
  const placement = ref<'bottom-start' | 'bottom-end'>('bottom-start');
  try {
    const api = owner.run(() =>
      useFloating(
        shallowRef(document.createElement('button')),
        shallowRef(document.createElement('div')),
        {placement, strategy},
      ),
    )!;
    await flush();
    expect(api.floatingStyles.value.position).toBe('absolute');

    const seen: string[] = [];
    owner.run(() =>
      watch(
        api.placement,
        () => {
          seen.push(api.floatingStyles.value.position);
        },
        {flush: 'sync'},
      ),
    );
    strategy.value = 'fixed';
    placement.value = 'bottom-end';
    await flush();
    expect(seen).toEqual(['fixed']);
  } finally {
    owner.stop();
  }
});
