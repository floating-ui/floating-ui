import {expect, test, type Page} from '@playwright/test';

import {click} from './utils/click';

async function set(page: Page, values: Record<string, string | boolean>) {
  await page.goto('http://localhost:1234/anchor');
  for (const [id, value] of Object.entries(values)) {
    await click(page, `[data-testid="${id}-${value}"]`);
  }
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}

async function expectSnapshot(page: Page, name: string) {
  expect(await page.locator('.container').screenshot()).toMatchSnapshot(
    `${name}.png`,
  );
}

['top', 'right', 'bottom', 'left'].forEach((side) => {
  ['start', 'center', 'end'].forEach((align) => {
    test(`places on ${side} ${align}`, async ({page}) => {
      await set(page, {side, align});
      await expectSnapshot(page, `${side}-${align}`);
    });
  });
});

['inline-start', 'inline-end'].forEach((side) => {
  [true, false].forEach((rtl) => {
    test(`resolves ${side} with rtl: ${rtl}`, async ({page}) => {
      await set(page, {rtl, side, align: 'start'});
      await expectSnapshot(page, `${side}-${rtl ? 'rtl' : 'ltr'}`);
    });
  });
});

[
  ['top', 'top'],
  ['bottom', 'bottom'],
  ['left', 'left'],
  ['right', 'right'],
  ['bottom', 'left'],
].forEach(([side, scroll]) => {
  test(`avoids collisions on ${side} when scrolled to ${scroll}`, async ({
    page,
  }) => {
    await set(page, {side, scroll});
    await expectSnapshot(page, `collision-${side}-${scroll}`);
  });
});

test('places long content beside the reference when it only fits there', async ({
  page,
}) => {
  await set(page, {long: true});
  await expectSnapshot(page, 'long');
});

test('marks an anchor that is scrolled out of view', async ({page}) => {
  await set(page, {scroll: 'hidden'});
  await expect(page.locator('.floating')).toHaveAttribute(
    'data-anchor-hidden',
    '',
  );
});
