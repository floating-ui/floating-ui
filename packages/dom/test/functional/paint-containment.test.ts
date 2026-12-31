import {expect, test} from '@playwright/test';

import {click} from './utils/click';

[
  // Paint containment has no effect on table rows and row groups, so the
  // floating element is visible past them and must not flip.
  {node: 'tr', testId: 'row', placement: 'bottom-start'},
  {node: 'tbody', testId: 'group', placement: 'bottom-start'},
  {node: 'thead', testId: 'group', placement: 'bottom-start'},
  {node: 'tfoot', testId: 'group', placement: 'bottom-start'},
  // Table cells do clip their descendants.
  {node: 'td', testId: 'cell', placement: 'top-start'},
  {node: 'th', testId: 'cell', placement: 'top-start'},
].forEach(({node, testId, placement}) => {
  test(`contain: paint ${node} is positioned on ${placement}`, async ({
    page,
  }) => {
    await page.goto('http://localhost:1234/paint-containment');
    await click(page, `[data-testid="contain-${node}"]`);

    const contained = page.locator(`${node}[data-testid="${testId}"]`);
    await expect(contained).toHaveCSS('contain', 'paint');
    expect((await contained.boundingBox())?.height).toBe(110);

    const floating = page.getByTestId('floating');
    await expect(floating).toHaveAttribute('data-placement', placement);

    // The whole floating element is visible, including any part of it that
    // extends past the contained node.
    const isVisible = await floating.evaluate((element) => {
      const {left, top, bottom} = element.getBoundingClientRect();
      return [top + 1, bottom - 1].every(
        (y) => document.elementFromPoint(left + 1, y) === element,
      );
    });
    expect(isVisible).toBe(true);
  });
});
