import {computePosition, flip, platform} from '../../src';

test('polyfill', () => {
  const element = document.createElement('div');
  const parent = document.createElement('div');
  expect(
    platform.getOffsetParent?.(element, (el) => {
      expect(el).toBe(element);
      return parent;
    }),
  ).toBe(parent);
});

const inBrowser = typeof IntersectionObserver === 'function';

test.runIf(inBrowser)(
  'walks a deep tree without exhausting the call stack',
  async () => {
    let floating = document.createElement('div');
    for (let i = 0; i < 18000; i++) {
      floating = floating.appendChild(document.createElement('div'));
    }
    floating.style.position = 'fixed';
    expect(await platform.getOffsetParent(floating)).toBe(window);
    await expect(
      computePosition(document.createElement('div'), floating, {
        middleware: [flip()],
      }),
    ).resolves.toBeDefined();
  },
);

test.runIf(inBrowser)(
  'finds the containing block outside a form with a control named parentNode',
  async () => {
    const container = document.createElement('div');
    container.style.transform = 'translateX(1px)';
    container.innerHTML =
      '<form><input name="parentNode"><div style="position:fixed"></div></form>';
    document.body.append(container);

    try {
      const floating = container.querySelector('div')!;
      expect(await platform.getOffsetParent(floating)).toBe(container);
    } finally {
      container.remove();
    }
  },
);
