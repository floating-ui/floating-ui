import {afterEach, expect, test} from 'vitest';
import {effectScope, shallowRef, ref} from 'vue';
import {useFloating} from '../src';
import type {
  Middleware,
  Placement,
  Strategy,
  ReferenceElement,
} from '../src/types';

const scopes: ReturnType<typeof effectScope>[] = [];
const flush = () => new Promise<void>((r) => setTimeout(r, 0));
afterEach(() => scopes.splice(0).forEach((s) => s.stop()));
async function setup(callback = false) {
  const pending: Array<() => void> = [];
  const scope = effectScope();
  scopes.push(scope);
  const reference = shallowRef<ReferenceElement | null>(null);
  const floating = shallowRef<HTMLElement | null>(null);
  const open = ref(true);
  const placement = ref<Placement>('bottom');
  const strategy = ref<Strategy>('absolute');
  const middleware = shallowRef<Middleware[]>([
    {
      name: 'gate',
      async fn() {
        const n = pending.length + 1;
        await new Promise<void>((r) => pending.push(r));
        return {x: 100 + n * 4, y: n * 2, data: {n}};
      },
    },
  ]);
  let attachments = 0;
  const api = scope.run(() =>
    useFloating(reference, floating, {
      open,
      placement,
      strategy,
      middleware,
      ...(callback
        ? {
            whileElementsMounted(_r, _f, update) {
              if (++attachments === 1) update();
              return () => {};
            },
          }
        : {}),
    }),
  )!;
  reference.value = document.createElement('button');
  floating.value = document.createElement('div');
  async function started(n: number) {
    for (let i = 0; i < 40 && pending.length < n; i++) await flush();
    expect(pending.length).toBe(n);
  }
  async function finish(i: number) {
    pending[i]();
    await flush();
  }
  function snapshot() {
    return {
      x: api.x.value,
      y: api.y.value,
      placement: api.placement.value,
      strategy: api.strategy.value,
      data: api.middlewareData.value,
      isPositioned: api.isPositioned.value,
    };
  }
  await started(1);
  return {
    scope,
    reference,
    floating,
    open,
    placement,
    strategy,
    middleware,
    api,
    pending,
    started,
    finish,
    snapshot,
  };
}

test('same-config in-order overlapping updates must progress during movement', async () => {
  const s = await setup();
  const trace: unknown[] = [];
  s.api.update();
  await s.started(2);
  // Each completion occurs while one newer computation is still pending.
  for (let i = 0; i < 5; i++) {
    await s.finish(i);
    trace.push(s.snapshot());
    s.api.update();
    await s.started(i + 3);
  }
  console.log('IN_ORDER_TRACE', JSON.stringify(trace));
  // Drain before assertions so no compute is abandoned.
  for (let i = 5; i < s.pending.length; i++) await s.finish(i);
  expect(trace).toEqual(
    Array.from({length: 5}, (_, i) => ({
      x: 104 + i * 4,
      y: (i + 1) * 2,
      placement: 'bottom',
      strategy: 'absolute',
      data: {gate: {n: i + 1}},
      isPositioned: true,
    })),
  );
});

test('same-config B-before-A must never regress after B applied', async () => {
  const s = await setup();
  s.api.update();
  await s.started(2);
  await s.finish(1);
  const latest = s.snapshot();
  expect(latest.x).toBe(108);
  await s.finish(0);
  expect(s.snapshot()).toEqual(latest);
});

test.each(['placement', 'strategy', 'middleware', 'open'] as const)(
  'A-B-A %s changes invalidate A even if current snapshots match',
  async (option) => {
    const s = await setup();
    const initial = s.snapshot();
    if (option === 'placement') {
      s.placement.value = 'top';
      s.placement.value = 'bottom';
    }
    if (option === 'strategy') {
      s.strategy.value = 'fixed';
      s.strategy.value = 'absolute';
    }
    if (option === 'middleware') {
      const a = s.middleware.value;
      s.middleware.value = [...a];
      s.middleware.value = a;
    }
    if (option === 'open') {
      s.open.value = false;
      s.open.value = true;
    }
    await s.started(3);
    await s.finish(0);
    expect(s.snapshot()).toEqual(initial);
    await s.finish(2);
    const latest = s.snapshot();
    await s.finish(1);
    expect(s.snapshot()).toEqual(latest);
    expect(latest.x).toBe(112);
  },
);

test('single then serial updates apply legitimate results', async () => {
  const s = await setup();
  await s.finish(0);
  expect(s.api.x.value).toBe(104);
  s.api.update();
  await s.started(2);
  await s.finish(1);
  expect(s.api.x.value).toBe(108);
  expect(s.api.isPositioned.value).toBe(true);
});

test('attach without replacement update still invalidates previous pending result', async () => {
  const s = await setup(true);
  const initial = s.snapshot();
  s.reference.value = document.createElement('button');
  await s.finish(0);
  expect(s.snapshot()).toEqual(initial);
  expect(s.pending.length).toBe(1);
});

test('scope disposal blocks both pending application and retained manual updates', async () => {
  const s = await setup();
  const initial = s.snapshot();
  s.scope.stop();
  await s.finish(0);
  expect(s.snapshot()).toEqual(initial);
  s.api.update();
  await flush();
  expect(s.pending.length).toBe(1);
});

test('closed-but-mounted fresh geometry stays allowed and never marks positioned', async () => {
  const s = await setup();
  s.open.value = false;
  await s.started(2);
  await s.finish(1);
  expect(s.api.x.value).toBe(108);
  expect(s.api.isPositioned.value).toBe(false);
  const closed = s.snapshot();
  await s.finish(0);
  expect(s.snapshot()).toEqual(closed);
});

test('missing elements issue no calculation and clearing invalidates pending', async () => {
  const s = await setup();
  const initial = s.snapshot();
  s.floating.value = null;
  s.api.update();
  await flush();
  expect(s.pending.length).toBe(1);
  await s.finish(0);
  expect(s.snapshot()).toEqual(initial);
});
