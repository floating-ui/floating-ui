import {expect, test} from 'vitest';
import {effectScope, shallowRef} from 'vue';

import {useFloating} from '../src';

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const cases = (['reference', 'floating'] as const).flatMap((last) =>
  (['clear', 'replace', 'ABA'] as const).flatMap((action) =>
    [true, false].map((compute) => ({last, action, compute})),
  ),
);

test.each(cases)(
  'mount callback $action of last-mounted $last (update=$compute) releases obsolete handles immediately',
  async ({last, action, compute}) => {
    const owner = effectScope();
    const reference = shallowRef<HTMLElement | null>(null);
    const floating = shallowRef<HTMLElement | null>(null);
    const gates: Array<() => void> = [];
    const cleaned: number[] = [];
    const acquired: number[] = [];
    const target = last === 'reference' ? reference : floating;
    const api = owner.run(() =>
      useFloating(reference, floating, {
        middleware: [
          {
            name: 'gate',
            async fn() {
              const n = gates.length + 1;
              await new Promise<void>((resolve) => gates.push(resolve));
              return {x: n * 10, y: n * 20, data: {n}};
            },
          },
        ],
        whileElementsMounted(_reference, _floating, update) {
          const id = acquired.length;
          acquired.push(id);
          if (compute) update();
          if (id === 0) {
            const original = target.value;
            if (action === 'replace') {
              target.value = document.createElement('div');
            } else {
              target.value = null;
              if (action === 'ABA') target.value = original;
            }
          }
          return () => cleaned.push(id);
        },
      }),
    )!;
    try {
      if (last === 'reference') {
        floating.value = document.createElement('div');
        reference.value = document.createElement('button');
      } else {
        reference.value = document.createElement('button');
        floating.value = document.createElement('div');
      }
      expect(cleaned).toEqual([0]);
      expect(acquired).toEqual(action === 'clear' ? [0] : [0, 1]);
      await flush();
      expect(gates).toHaveLength(compute ? acquired.length : 0);
      if (compute) {
        gates[0]();
        await flush();
        expect(api.x.value).toBe(0);
        expect(api.y.value).toBe(0);
        expect(api.middlewareData.value).toEqual({});
        expect(api.isPositioned.value).toBe(false);
        if (action !== 'clear') {
          gates[1]();
          await flush();
          expect(api.x.value).toBe(20);
          expect(api.y.value).toBe(40);
          expect(api.middlewareData.value).toEqual({gate: {n: 2}});
          expect(api.isPositioned.value).toBe(true);
        }
      }
    } finally {
      owner.stop();
      owner.stop();
      for (const release of gates) release();
      await flush();
    }
    expect(cleaned.slice().sort()).toEqual(acquired.slice().sort());
    expect(new Set(cleaned).size).toBe(cleaned.length);
  },
);

test.each(
  (['reference', 'floating'] as const).flatMap((last) =>
    (['clear', 'replace', 'stop'] as const).map((action) => ({last, action})),
  ),
)(
  'late cleanup can $action after callback replaces last-mounted $last',
  ({last, action}) => {
    const owner = effectScope();
    const reference = shallowRef<HTMLElement | null>(null);
    const floating = shallowRef<HTMLElement | null>(null);
    const target = last === 'reference' ? reference : floating;
    const acquired: number[] = [];
    const cleaned: number[] = [];
    owner.run(() =>
      useFloating(reference, floating, {
        whileElementsMounted() {
          const id = acquired.length;
          acquired.push(id);
          if (id === 0) target.value = document.createElement('div');
          return () => {
            cleaned.push(id);
            if (id === 0) {
              if (action === 'clear') target.value = null;
              if (action === 'replace')
                target.value = document.createElement('div');
              if (action === 'stop') owner.stop();
            }
          };
        },
      }),
    );
    try {
      if (last === 'reference') {
        floating.value = document.createElement('div');
        reference.value = document.createElement('button');
      } else {
        reference.value = document.createElement('button');
        floating.value = document.createElement('div');
      }
      expect(cleaned).toEqual([0, 1]);
      expect(acquired).toEqual(action === 'replace' ? [0, 1, 2] : [0, 1]);
    } finally {
      owner.stop();
      owner.stop();
    }
    expect(cleaned).toEqual(acquired);
  },
);

test.each(
  (['reference', 'floating'] as const).flatMap((last) =>
    (['intact', 'clear-after-return'] as const).map((timing) => ({
      last,
      timing,
    })),
  ),
)('valid mount callback control $last $timing', async ({last, timing}) => {
  const owner = effectScope();
  const reference = shallowRef<HTMLElement | null>(null);
  const floating = shallowRef<HTMLElement | null>(null);
  const gates: Array<() => void> = [];
  let cleaned = 0;
  const api = owner.run(() =>
    useFloating(reference, floating, {
      middleware: [
        {
          name: 'gate',
          async fn() {
            await new Promise<void>((resolve) => gates.push(resolve));
            return {x: 73, y: 91};
          },
        },
      ],
      whileElementsMounted(_reference, _floating, update) {
        update();
        return () => cleaned++;
      },
    }),
  )!;
  try {
    if (last === 'reference') {
      floating.value = document.createElement('div');
      reference.value = document.createElement('button');
    } else {
      reference.value = document.createElement('button');
      floating.value = document.createElement('div');
    }
    await flush();
    expect(gates).toHaveLength(1);
    expect(cleaned).toBe(0);
    if (timing === 'clear-after-return') {
      if (last === 'reference') reference.value = null;
      else floating.value = null;
      expect(cleaned).toBe(1);
    }
    gates[0]();
    await flush();
    expect(api.x.value).toBe(timing === 'intact' ? 73 : 0);
    expect(api.y.value).toBe(timing === 'intact' ? 91 : 0);
    expect(api.isPositioned.value).toBe(timing === 'intact');
  } finally {
    owner.stop();
    for (const release of gates) release();
    await flush();
  }
  expect(cleaned).toBe(1);
});
