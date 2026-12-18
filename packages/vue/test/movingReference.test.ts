import {expect, test} from 'vitest';
import {effectScope, shallowRef} from 'vue';
import {useFloating} from '../src';
import type {ReferenceElement} from '../src/types';

test.each([false, true])(
  'moving virtual reference progresses with initially positioned=%s',
  async (positioned) => {
    const scope = effectScope();
    let left = 120;
    const reference = shallowRef<ReferenceElement | null>(null);
    const floating = shallowRef<HTMLElement | null>(null);
    const gates: Array<() => void> = [];
    const flush = () => new Promise<void>((r) => setTimeout(r, 0));
    const api = scope.run(() =>
      useFloating(reference, floating, {
        middleware: [
          {
            name: 'gate',
            async fn() {
              const request = gates.length;
              await new Promise<void>((r) => gates.push(r));
              return {data: {request}};
            },
          },
        ],
      }),
    )!;
    const traces: unknown[] = [];
    async function start() {
      const before = gates.length;
      api.update();
      for (let i = 0; i < 40 && gates.length === before; i++) await flush();
      expect(gates.length).toBe(before + 1);
    }
    try {
      reference.value = {
        getBoundingClientRect: () => new DOMRect(left, 10, 0, 0),
      };
      floating.value = document.createElement('div');
      for (let i = 0; i < 40 && gates.length === 0; i++) await flush();
      expect(gates.length).toBe(1);
      // Test progress both from an initial pending result and an applied result.
      if (positioned) {
        gates[0]();
        await flush();
        expect(api.x.value).toBe(120);
      }
      left = 124;
      await start();
      left = 128;
      await start();
      if (!positioned) {
        gates[0]();
        await flush();
        expect(api.x.value).toBe(120);
        expect(api.isPositioned.value).toBe(true);
      }
      for (let i = 1; i <= 5; i++) {
        gates[i]();
        await flush();
        traces.push({
          x: api.x.value,
          data: api.middlewareData.value,
          isPositioned: api.isPositioned.value,
        });
        left += 4;
        await start();
      }
      console.log('MOVING_RECT_TRACE', JSON.stringify(traces));
      for (let i = 6; i < gates.length; i++) {
        gates[i]();
        await flush();
      }
      console.log('AFTER_STOP', api.x.value, api.middlewareData.value);
      expect(api.x.value).toBe(148);
      expect(traces).toEqual(
        Array.from({length: 5}, (_, i) => ({
          x: 124 + i * 4,
          data: {gate: {request: i + 1}},
          isPositioned: true,
        })),
      );
    } finally {
      scope.stop();
    }
  },
);
