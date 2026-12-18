import {expect, test} from 'vitest';
import {effectScope, ref, shallowRef, watch} from 'vue';
import {useFloating} from '../src';

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

test.each(['none', 'close', 'placement', 'stop', 'replace'] as const)(
  'synchronous x consumer can %s during application without stale positioned true',
  async (action) => {
    const owner = effectScope();
    const consumer = effectScope();
    const open = ref(true);
    const placement = ref<'bottom' | 'top'>('bottom');
    const reference = shallowRef<HTMLElement | null>(null);
    const floating = shallowRef<HTMLElement | null>(null);
    const pending: Array<() => void> = [];
    const api = owner.run(() =>
      useFloating(reference, floating, {
        open,
        placement,
        middleware: [
          {
            name: 'defer',
            async fn() {
              const index = pending.length;
              await new Promise<void>((r) => pending.push(r));
              return {x: 100 + index, y: 200 + index, data: {index}};
            },
          },
        ],
      }),
    )!;
    try {
      reference.value = document.createElement('button');
      floating.value = document.createElement('div');
      for (let i = 0; i < 40 && !pending.length; i++) await flush();
      expect(pending.length).toBe(1);
      consumer.run(() =>
        watch(
          api.x,
          () => {
            if (action === 'close') open.value = false;
            if (action === 'placement') placement.value = 'top';
            if (action === 'stop') owner.stop();
            if (action === 'replace')
              floating.value = document.createElement('div');
          },
          {flush: 'sync', once: true},
        ),
      );
      pending[0]();
      await flush();
      console.log(
        'SYNC_REENTRY',
        action,
        JSON.stringify({
          open: open.value,
          x: api.x.value,
          y: api.y.value,
          data: api.middlewareData.value,
          isPositioned: api.isPositioned.value,
          requests: pending.length,
        }),
      );
      const positioned = api.isPositioned.value;
      for (let i = 1; i < pending.length; i++) pending[i]();
      await flush();
      expect(positioned).toBe(action === 'none');
    } finally {
      consumer.stop();
      owner.stop();
      for (const release of pending) release();
      await flush();
    }
  },
);

test('negative control: closing after accepted completion synchronously resets positioned', async () => {
  const owner = effectScope();
  const open = ref(true);
  const reference = shallowRef<HTMLElement | null>(null);
  const floating = shallowRef<HTMLElement | null>(null);
  const api = owner.run(() =>
    useFloating(reference, floating, {
      open,
      middleware: [{name: 'valid', fn: () => ({x: 100, y: 200})}],
    }),
  )!;
  try {
    reference.value = document.createElement('button');
    floating.value = document.createElement('div');
    for (let i = 0; i < 40 && !api.isPositioned.value; i++) await flush();
    expect(api.isPositioned.value).toBe(true);
    open.value = false;
    expect(api.isPositioned.value).toBe(false);
    await flush();
    expect(api.isPositioned.value).toBe(false);
  } finally {
    owner.stop();
  }
});
