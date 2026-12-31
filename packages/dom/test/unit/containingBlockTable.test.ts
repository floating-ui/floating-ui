import {afterEach, expect, test} from 'vitest';

import {computePosition, platform} from '../../src';

afterEach(() => {
  document.body.removeAttribute('style');
  document.body.replaceChildren();
});

function setup(tableStyle: string, cellStyle: string) {
  document.body.style.margin = '0';
  const wrapper = document.createElement('div');
  wrapper.style.padding = '50px 70px';
  const table = document.createElement('table');
  table.style.cssText = tableStyle;
  const cell = table.insertRow().insertCell();
  cell.style.cssText = `padding:30px;${cellStyle}`;
  const reference = document.createElement('div');
  reference.style.cssText = 'width:70px;height:24px';
  const floating = document.createElement('div');
  floating.style.cssText =
    'position:absolute;top:0;left:0;width:90px;height:30px';
  cell.append(reference, floating);
  wrapper.append(table);
  document.body.append(wrapper);
  return {table, cell, reference, floating};
}

// Positions and `offsetParent` need real layout, so these only run in the
// browser test environment (`pnpm test:browser`). Under jsdom they are skipped.
const inBrowser = typeof IntersectionObserver === 'function';

const styles = [
  'transform:translate(24px,17px)',
  'will-change:transform',
  'filter:blur(0)',
  'contain:layout',
];

for (const style of styles) {
  for (const node of ['table', 'cell'] as const) {
    test.runIf(inBrowser)(
      `a static ${node} with ${style} is the offset parent of an absolute element`,
      async () => {
        const elements = setup(
          node === 'table' ? style : '',
          node === 'cell' ? style : '',
        );
        const {reference, floating} = elements;
        expect(await platform.getOffsetParent?.(floating)).toBe(elements[node]);

        const {x, y} = await computePosition(reference, floating, {
          placement: 'bottom-start',
        });
        Object.assign(floating.style, {left: `${x}px`, top: `${y}px`});

        const referenceRect = reference.getBoundingClientRect();
        const floatingRect = floating.getBoundingClientRect();
        expect(floatingRect.left).toBeCloseTo(referenceRect.left);
        expect(floatingRect.top).toBeCloseTo(referenceRect.bottom);
      },
    );
  }
}

test.runIf(inBrowser)(
  'a static table and cell without containing block styles are skipped',
  async () => {
    const {floating} = setup('', '');
    expect(await platform.getOffsetParent?.(floating)).toBe(window);
  },
);
