import type {ClientRectObject} from '@floating-ui/utils';

import {computePosition, inline, rectToClientRect} from '../../src';
import {getRectsByLine} from '../../src/middleware/inline';
import type {Platform} from '../../src/types';

describe('getRectsByLine', () => {
  test('single line', () => {
    expect(
      getRectsByLine([
        rectToClientRect({x: 0, y: 0, width: 10, height: 10}),
        rectToClientRect({x: 10, y: 0, width: 10, height: 10}),
        rectToClientRect({x: 20, y: 0, width: 10, height: 10}),
      ]),
    ).toEqual([rectToClientRect({x: 0, y: 0, width: 30, height: 10})]);
  });

  test('multiple lines', () => {
    expect(
      getRectsByLine([
        rectToClientRect({x: 0, y: 0, width: 10, height: 10}),
        rectToClientRect({x: 10, y: 0, width: 10, height: 10}),
        rectToClientRect({x: 20, y: 0, width: 10, height: 10}),
        rectToClientRect({x: 20, y: 10, width: 100, height: 10}),
      ]),
    ).toEqual([
      rectToClientRect({x: 0, y: 0, width: 30, height: 10}),
      rectToClientRect({x: 20, y: 10, width: 100, height: 10}),
    ]);
  });

  test('multiple lines, different heights and y coords', () => {
    expect(
      getRectsByLine([
        rectToClientRect({x: 0, y: 0, width: 10, height: 10}),
        rectToClientRect({x: 10, y: 3, width: 10, height: 8}),
        rectToClientRect({x: 20, y: 1, width: 10, height: 5}),
      ]),
    ).toEqual([rectToClientRect({x: 0, y: 0, width: 30, height: 11})]);
  });

  test('multiple lines, different heights and y coords, with a gap', () => {
    expect(
      getRectsByLine([
        rectToClientRect({x: 0, y: 0, width: 10, height: 10}),
        rectToClientRect({x: 10, y: 3, width: 10, height: 8}),
        rectToClientRect({x: 20, y: 1, width: 10, height: 5}),
        rectToClientRect({x: 20, y: 20, width: 10, height: 5}),
      ]),
    ).toEqual([
      rectToClientRect({x: 0, y: 0, width: 30, height: 11}),
      rectToClientRect({x: 20, y: 20, width: 10, height: 5}),
    ]);
  });

  test('short rect in group should not truncate line-height threshold', () => {
    // When a short rect (e.g. a small superscript/subscript) appears after a tall rect
    // in the same group, prevRect.height becomes small. Subsequent rects that are still
    // within the tall rect's vertical extent must NOT be split into a new group.
    expect(
      getRectsByLine([
        rectToClientRect({x: 0, y: 0, width: 10, height: 20}), // tall – line 1
        rectToClientRect({x: 10, y: 5, width: 10, height: 3}), // short inline – line 1
        rectToClientRect({x: 20, y: 7, width: 10, height: 5}), // within tall rect – line 1
        rectToClientRect({x: 0, y: 30, width: 30, height: 10}), // clearly line 2
      ]),
    ).toEqual([
      rectToClientRect({x: 0, y: 0, width: 30, height: 20}),
      rectToClientRect({x: 0, y: 30, width: 30, height: 10}),
    ]);
  });
});

describe('inline', () => {
  function createPlatform(clientRects: Array<ClientRectObject>): Platform {
    return {
      getElementRects: ({reference}: any) => {
        const rect = reference.getBoundingClientRect?.() ?? {
          x: 0,
          y: 0,
          width: 100,
          height: 100,
        };
        return {
          reference: {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
          },
          floating: {x: 0, y: 0, width: 50, height: 50},
        };
      },
      getDimensions: () => ({width: 50, height: 50}),
      getClientRects: () => clientRects,
    } as unknown as Platform;
  }

  test('no-ops when there are no client rects', async () => {
    const {x, y} = await computePosition(
      {},
      {},
      {
        platform: createPlatform([]),
        middleware: [inline()],
      },
    );

    // The original reference rect is kept instead of resetting to one with
    // non-finite values.
    expect(x).toBe(25);
    expect(y).toBe(100);
  });

  test('chooses the disjoined rect containing the point (LTR)', async () => {
    // Top fragment sits to the right of the bottom fragment.
    const {x, y} = await computePosition(
      {},
      {},
      {
        platform: createPlatform([
          rectToClientRect({x: 200, y: 0, width: 100, height: 20}),
          rectToClientRect({x: 0, y: 20, width: 100, height: 20}),
        ]),
        middleware: [inline({x: 250, y: 10})],
      },
    );

    expect(x).toBe(225);
    expect(y).toBe(20);
  });

  test('chooses the disjoined rect containing the point (RTL)', async () => {
    // Top fragment sits to the left of the bottom fragment.
    const {x, y} = await computePosition(
      {},
      {},
      {
        platform: createPlatform([
          rectToClientRect({x: 0, y: 0, width: 100, height: 20}),
          rectToClientRect({x: 200, y: 20, width: 100, height: 20}),
        ]),
        middleware: [inline({x: 50, y: 10})],
      },
    );

    expect(x).toBe(25);
    expect(y).toBe(20);
  });

  test('preserves an element reference as contextElement when resetting rects', async () => {
    const reference = {id: 'span-in-iframe'};
    const seenContextElements: Array<unknown> = [];

    const {x, y} = await computePosition(
      reference,
      {},
      {
        platform: {
          getElementRects: ({reference: ref}: any) => {
            const contextElement = ref === reference ? ref : ref.contextElement;
            seenContextElements.push(contextElement);
            const rect = ref.getBoundingClientRect?.() ?? {
              x: 10,
              y: 20,
              width: 100,
              height: 40,
            };
            const iframeOffset = contextElement === reference ? 200 : 0;
            return {
              reference: {
                x: rect.x + iframeOffset,
                y: rect.y + iframeOffset,
                width: rect.width,
                height: rect.height,
              },
              floating: {x: 0, y: 0, width: 50, height: 50},
            };
          },
          getDimensions: () => ({width: 50, height: 50}),
          getClientRects: () => [
            rectToClientRect({x: 10, y: 20, width: 100, height: 20}),
            rectToClientRect({x: 10, y: 40, width: 40, height: 20}),
          ],
          isElement: (el: unknown) => el === reference,
        } as unknown as Platform,
        middleware: [inline()],
      },
    );

    expect(seenContextElements).toEqual([reference, reference, reference]);
    // Bottom placement centers on the last line rect (x: 10..50, bottom: 60)
    // plus the 200px iframe offset.
    expect(x).toBe(205);
    expect(y).toBe(260);
  });

  test('preserves contextElement from a virtual reference when resetting rects', async () => {
    const contextElement = {id: 'span-in-iframe'};
    const virtualReference = {
      contextElement,
      getBoundingClientRect: () =>
        rectToClientRect({x: 10, y: 20, width: 100, height: 40}),
    };
    const seenContextElements: Array<unknown> = [];

    const {x, y} = await computePosition(
      virtualReference,
      {},
      {
        platform: {
          getElementRects: ({reference: ref}: any) => {
            seenContextElements.push(ref.contextElement);
            const rect = ref.getBoundingClientRect();
            const iframeOffset =
              ref.contextElement === contextElement ? 150 : 0;
            return {
              reference: {
                x: rect.x + iframeOffset,
                y: rect.y + iframeOffset,
                width: rect.width,
                height: rect.height,
              },
              floating: {x: 0, y: 0, width: 50, height: 50},
            };
          },
          getDimensions: () => ({width: 50, height: 50}),
          getClientRects: () => [
            rectToClientRect({x: 10, y: 20, width: 100, height: 20}),
            rectToClientRect({x: 10, y: 40, width: 40, height: 20}),
          ],
          isElement: (el: unknown) => el === contextElement,
        } as unknown as Platform,
        middleware: [inline()],
      },
    );

    expect(seenContextElements).toEqual([
      contextElement,
      contextElement,
      contextElement,
    ]);
    expect(x).toBe(155);
    expect(y).toBe(210);
  });

  test('prefers the element reference over a shadowed contextElement property', async () => {
    const shadowedControl = {id: 'named-input'};
    const formReference = {contextElement: shadowedControl};
    let resetContextElement: unknown;

    await computePosition(
      formReference,
      {},
      {
        platform: {
          getElementRects: ({reference: ref}: any) => {
            if (ref !== formReference) {
              resetContextElement = ref.contextElement;
            }
            return {
              reference: {x: 0, y: 0, width: 100, height: 20},
              floating: {x: 0, y: 0, width: 50, height: 50},
            };
          },
          getDimensions: () => ({width: 50, height: 50}),
          getClientRects: () => [
            rectToClientRect({x: 0, y: 0, width: 100, height: 20}),
          ],
          isElement: (el: unknown) => el === formReference,
        } as unknown as Platform,
        middleware: [inline()],
      },
    );

    expect(resetContextElement).toBe(formReference);
  });
});
