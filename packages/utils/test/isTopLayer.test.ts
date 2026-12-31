import {expect, test, vi} from 'vitest';

import {isTopLayer} from '../src/dom';

function fakeElement(matches: (selector: string) => boolean) {
  return {matches: vi.fn(matches)} as unknown as Element;
}

test('queries both top-layer selectors', () => {
  for (const name of [':popover-open', ':modal']) {
    expect(isTopLayer(fakeElement((s) => s.includes(name)))).toBe(true);
  }
  expect(isTopLayer(fakeElement(() => false))).toBe(false);
});

test('only tries an unsupported selector once', async () => {
  vi.resetModules();
  const {isTopLayer} = await import('../src/dom');
  const element = fakeElement(() => {
    throw new DOMException('', 'SyntaxError');
  });
  expect(isTopLayer(element)).toBe(false);
  expect(isTopLayer(element)).toBe(false);
  expect(element.matches).toHaveBeenCalledTimes(1);
});

test('ignores an element whose `matches` is shadowed', () => {
  // A form control named `matches` replaces the method on its <form>.
  const form = {matches: document.createElement('input')} as unknown as Element;
  expect(isTopLayer(form)).toBe(false);
  expect(isTopLayer(fakeElement(() => true))).toBe(true);
});
