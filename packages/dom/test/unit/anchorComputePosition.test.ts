import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';

import {computePosition} from '../../src/anchor/computePosition';
import type {Align, AnchorOptions, Side} from '../../src/anchor';

const inBrowser = typeof IntersectionObserver === 'function';

describe('computePosition', () => {
  let anchor: HTMLElement;
  let floating: HTMLElement;

  // A 100x20 anchor 20px above the bottom of the viewport and a 50x40 floating: it fits above,
  // not below.
  beforeEach(() => {
    anchor = document.createElement('div');
    floating = document.createElement('div');
    anchor.style.cssText = `position: absolute; left: 100px; top: ${
      window.innerHeight - 40
    }px; width: 100px; height: 20px;`;
    floating.style.cssText =
      'position: absolute; left: 0; top: 0; width: 50px; height: 40px;';
    document.body.append(anchor, floating);
  });

  afterEach(() => {
    document.body.replaceChildren();
    document.body.removeAttribute('style');
    window.scrollTo?.(0, 0);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function compute(
    side: Side,
    align: Align,
    options: Partial<AnchorOptions> = {},
  ) {
    return computePosition(anchor, floating, {
      side,
      align,
      ...options,
    });
  }

  function appendContainer(style: string) {
    const container = document.createElement('div');
    container.style.cssText = style;
    document.body.append(container);
    return container;
  }

  // Applies the position, and returns the distance between the anchor and the floating below it.
  function getGap(positionMethod: 'absolute' | 'fixed' = 'absolute') {
    const {x, y} = compute('bottom', 'start', {positionMethod, sideOffset: 10});
    floating.style.position = positionMethod;
    floating.style.translate = `${x}px ${y}px`;
    const anchorRect = anchor.getBoundingClientRect();
    const rect = floating.getBoundingClientRect();
    return {x: rect.left - anchorRect.left, y: rect.top - anchorRect.bottom};
  }

  test.each(['anchor', 'floating', 'both'])(
    'ignores a form control named parentNode (%s inside)',
    (inside) => {
      const container = appendContainer('');
      container.innerHTML = '<form><input name="parentNode"></form>';
      const form = container.firstElementChild!;
      if (inside !== 'floating') form.append(anchor);
      if (inside !== 'anchor') form.append(floating);

      expect(compute('bottom', 'start')).toMatchObject({align: 'start'});
    },
  );

  test('reports a detached anchor as hidden', () => {
    anchor.remove();

    expect(compute('bottom', 'center').anchorHidden).toBe(true);
  });

  describe.runIf(inBrowser)('layout', () => {
    test.each(['parentNode', 'assignedSlot'])(
      'finds the ancestors of a form with a control named %s',
      (name) => {
        const container = appendContainer(
          'position: absolute; left: 30px; top: 40px; width: 300px; height: 200px; overflow: hidden;',
        );
        container.innerHTML = `<form style="margin: 0"><input name="${name}"></form>`;
        container.firstElementChild!.append(anchor, floating);
        anchor.style.top = '170px';

        // Relative to the container, and flipped at its edge.
        expect(compute('bottom', 'start')).toMatchObject({
          side: 'top',
          x: 100,
          y: 130,
        });
      },
    );

    test.each(['none', 'shift'] as const)(
      'keeps the alignment when the side overflows (align: %s)',
      (alignAvoidance) => {
        // `end` would be the only alignment that fits.
        anchor.style.top = '20px';
        const options = {
          sideOffset: ({align}: {align: Align}) => (align === 'start' ? 30 : 0),
        };
        expect(
          compute('top', 'start', {
            ...options,
            collisionBoundary: new DOMRect(0, 0, 500, 60),
            collisionPadding: 0,
            collisionAvoidance: {align: alignAvoidance},
          }).align,
        ).toBe('start');
      },
    );

    test.each([undefined, 'flip', 'shift', 'none'] as const)(
      'never changes the side with side: none (align: %s)',
      (alignAvoidance) => {
        const {clientWidth, clientHeight} = document.documentElement;
        anchor.style.cssText += `left: ${clientWidth - 45}px; width: 40px;`;
        floating.style.width = '100px';
        // It doesn't fit below, and with `start` not on the right either.
        anchor.style.top = `${clientHeight - 30}px`;

        expect(
          compute('bottom', 'start', {
            collisionAvoidance: {side: 'none', align: alignAvoidance},
          }),
        ).toMatchObject({
          side: 'bottom',
          align:
            alignAvoidance === 'shift' || alignAvoidance === 'none'
              ? 'start'
              : 'end',
        });
      },
    );

    test('keeps the side with side: none when no alignment fits', () => {
      floating.style.width = '120px';
      anchor.style.top = '200px';
      expect(
        compute('bottom', 'start', {
          // Only fits above or on the right.
          alignOffset: ({side}: {side: string}) => (side === 'top' ? -10 : 0),
          collisionBoundary: new DOMRect(85, 0, 130, 500),
          collisionPadding: 0,
          collisionAvoidance: {side: 'none'},
        }).side,
      ).toBe('bottom');
    });

    test.each([undefined, 'flip', 'shift', 'none'] as const)(
      'never changes the side with side: shift (align: %s)',
      (alignAvoidance) => {
        const {clientWidth, clientHeight} = document.documentElement;
        anchor.style.left = '5px';
        anchor.style.top = `${clientHeight / 2}px`;
        floating.style.width = `${clientWidth - 10}px`;

        expect(
          compute('bottom', 'start', {
            collisionAvoidance: {side: 'shift', align: alignAvoidance},
          }),
        ).toMatchObject({side: 'bottom', align: 'start', x: 5});
      },
    );

    test('does not flip a floating that fits exactly in a scaled container', () => {
      const container = appendContainer(
        'position: absolute; left: 0; top: 10px; width: 200px; height: 150px; overflow: hidden; transform: scale(1.1); transform-origin: 0 0;',
      );
      container.append(anchor, floating);
      anchor.style.left = '0';
      // Makes up for the extra pixel that flipping asks for.
      const options = {collisionPadding: -1};
      const sides = new Set<string>();
      for (let top = 60; top < 90; top++) {
        anchor.style.top = `${top}px`;
        floating.style.height = `${130 - top}px`;
        sides.add(compute('bottom', 'center', options).side);
      }
      expect([...sides]).toEqual(['bottom']);

      anchor.style.top = '89.25px';
      expect(compute('bottom', 'center', options).side).toBe('top');
    });

    test('skips a positioned wrapper without a box', () => {
      const container = appendContainer(
        'position: absolute; left: 120px; top: 100px;',
      );
      const wrapper = document.createElement('div');
      wrapper.style.cssText = 'display: contents; position: relative;';
      container.append(wrapper);
      wrapper.append(floating);
      anchor.style.top = '200px';
      expect(getGap()).toEqual({x: 0, y: 10});
    });

    test('places the floating next to the anchor', () => {
      expect(compute('right', 'end', {sideOffset: 5})).toMatchObject({
        side: 'right',
        align: 'end',
        anchorHidden: false,
        x: 205,
        y: window.innerHeight - 60,
      });
    });

    test.each([
      {dpr: 1, x: 72, y: 10},
      {dpr: 1.25, x: 71.2, y: 10.4},
      {dpr: 2, x: 71.5, y: 10.5},
    ])(
      'rounds the position to device pixels at a ratio of $dpr',
      ({dpr, x, y}) => {
        vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(dpr);
        anchor.style.cssText =
          'position: absolute; left: 71.5px; top: 0; width: 100px; height: 10.3px;';

        expect(compute('bottom', 'start')).toMatchObject({x, y});
      },
    );

    test('flips while measuring the anchor once', () => {
      const getRect = vi.spyOn(anchor, 'getBoundingClientRect');

      expect(compute('bottom', 'center')).toMatchObject({
        side: 'top',
        x: 125,
        y: window.innerHeight - 80,
      });
      expect(getRect).toHaveBeenCalledTimes(1);
    });

    test('keeps the side when it may not be avoided', () => {
      expect(
        compute('bottom', 'center', {collisionAvoidance: {side: 'none'}}).side,
      ).toBe('bottom');
    });

    test('measures again only when the available size resizes the floating', () => {
      const getRect = vi.spyOn(anchor, 'getBoundingClientRect');
      const params = {
        collisionPadding: 0,
        collisionAvoidance: {side: 'none'},
      } as const;

      compute('bottom', 'center', params);
      expect(getRect).toHaveBeenCalledTimes(1);

      floating.style.maxHeight = 'var(--available-height)';
      floating.style.removeProperty('--available-height');
      compute('bottom', 'center', params);

      // Shrunk to the 20px below the anchor, then stable.
      expect(floating.offsetHeight).toBe(20);
      expect(getRect).toHaveBeenCalledTimes(3);
    });

    test('accepts a capped side once the floating has been sized', () => {
      // 110px above the anchor and 100px below it.
      const container = appendContainer(
        'position: absolute; top: 0; left: 0; width: 300px; height: 230px; overflow: hidden;',
      );
      anchor.style.top = '110px';
      container.append(anchor, floating);

      // It fits exactly within the padding, but not within the extra pixels flip asks for.
      floating.style.height = '95px';
      expect(compute('bottom', 'center').side).toBe('top');

      // The available size makes it that tall.
      floating.style.height = 'var(--available-height)';
      floating.style.setProperty('--available-height', '90px');
      expect(compute('bottom', 'center').side).toBe('bottom');
      expect(floating.offsetHeight).toBe(95);
    });

    test('positions against the inline rect of the side', () => {
      const getAnchorRect = vi.fn(
        () => new DOMRect(130, window.innerHeight - 40, 10, 20),
      );

      // Centered on the 10px rect instead of the 100px anchor.
      expect(compute('top', 'center', {getAnchorRect})).toMatchObject({
        x: 110,
        y: window.innerHeight - 80,
      });
      expect(getAnchorRect).toHaveBeenCalledWith(anchor, 'top');
    });

    test('moves an aligned floating so its arrow reaches a narrow anchor', () => {
      const arrow = document.createElement('div');
      arrow.style.cssText = 'position: absolute; width: 10px; height: 10px;';
      floating.append(arrow);
      anchor.style.width = '10px';

      const result = compute('top', 'start', {arrowPadding: 10, arrow});

      // The arrow is centered on the anchor at 105px.
      expect(result).toMatchObject({x: 90, y: window.innerHeight - 80});
      expect(result.arrowX).toBe(10);
      expect(result.arrowY).toBe(undefined);
      expect(result.arrowUncentered).toBe(false);
    });

    test('ignores floating-point noise when the arrow is centered', () => {
      const arrow = document.createElement('div');
      arrow.style.cssText = 'position: absolute; width: 10px; height: 10px;';
      floating.append(arrow);

      const uncentered = Array.from({length: 50}, (_, index) => {
        anchor.style.left = `${100 + index * 0.37}px`;
        anchor.style.width = `${10 + index * 0.13}px`;
        return compute('top', 'start', {arrowPadding: 14.1, arrow})
          .arrowUncentered;
      });

      expect(uncentered).not.toContain(true);
    });

    test('keeps the side offset when moving for the arrow resizes the floating', () => {
      const arrow = document.createElement('div');
      arrow.style.cssText = 'position: absolute; width: 10px; height: 10px;';
      floating.append(arrow);
      floating.style.height = 'min(400px, var(--available-height))';
      anchor.style.cssText =
        'position: absolute; left: 100px; top: 100px; width: 10px; height: 10px;';

      const {arrowUncentered, x} = compute('right', 'end', {
        sideOffset: 8,
        arrow,
        arrowPadding: 14,
        collisionPadding: 0,
        collisionAvoidance: {side: 'none', align: 'none'},
      });

      expect(floating.offsetHeight).toBeLessThan(400);
      // The arrow couldn't reach the anchor, so the floating had to move for it.
      expect(arrowUncentered).toBe(true);
      expect(x).toBe(118);
    });

    test.each([
      {edge: 'top', inside: '-19px', outside: '-20px'},
      {edge: 'bottom', inside: '-19px', outside: '-20px'},
      {edge: 'left', inside: '-99px', outside: '-100px'},
      {edge: 'right', inside: '-99px', outside: '-100px'},
    ])(
      'reports an anchor past the $edge of the viewport as hidden',
      ({edge, inside, outside}) => {
        anchor.style.cssText =
          'position: fixed; left: auto; top: auto; width: 100px; height: 20px;';

        anchor.style.setProperty(edge, inside);
        expect(compute('bottom', 'center').anchorHidden).toBe(false);

        anchor.style.setProperty(edge, outside);
        expect(compute('bottom', 'center').anchorHidden).toBe(true);
      },
    );

    test('reports an anchor that its scroll container clips as hidden', () => {
      const scroller = appendContainer(
        'position: relative; overflow: auto; height: 100px;',
      );
      anchor.style.top = '120px';
      scroller.append(anchor);
      expect(compute('bottom', 'center').anchorHidden).toBe(true);

      scroller.scrollTop = 40;
      expect(compute('bottom', 'center').anchorHidden).toBe(false);
    });

    test('ignores a clipping ancestor that a nested popover escapes', () => {
      const container = appendContainer(
        'position: absolute; top: 0; left: 0; width: 100px; height: 100px; overflow: hidden; transform: scale(1);',
      );
      const popover = document.createElement('div');
      popover.popover = 'manual';
      popover.style.cssText =
        'inset: 0; margin: 0; border: 0; padding: 0; width: 100%; height: 100%;';
      container.append(popover);
      popover.append(floating);
      popover.showPopover();
      anchor.style.top = '150px';

      expect(compute('bottom', 'center')).toMatchObject({x: 125, y: 170});
    });

    test.each([
      {name: 'a positioned element', style: 'position: relative;'},
      {name: 'a transformed element', style: 'transform: translateX(10px);'},
      {
        name: 'a transformed table cell',
        style: 'display: table-cell; transform: scale(1);',
      },
      {
        name: 'a scaled element with a border',
        style: 'border: 8px solid; transform: scale(2);',
      },
      {name: 'a filtered element', style: 'filter: blur(0);'},
      {name: 'an element with contained layout', style: 'contain: layout;'},
      {
        name: 'an element with skippable contents',
        style: 'content-visibility: auto;',
      },
      {name: 'a static element', style: ''},
    ])('positions within $name', ({style}) => {
      const container = appendContainer(
        `${style} transform-origin: 0 0; margin: 30px; padding: 7px; width: 200px; height: 100px;`,
      );
      container.append(floating);
      anchor.style.top = '10px';
      const scale = style.includes('scale(2)') ? 2 : 1;

      expect(getGap()).toEqual({x: 0, y: 10 * scale});
    });

    test.each(['absolute', 'fixed'] as const)(
      'positions a %s floating within a transformed and scrolled <body>',
      (positionMethod) => {
        document.body.style.cssText =
          'margin: 20px; border: 4px solid; transform: translate(5px, 7px); height: 5000px;';
        window.scrollTo(0, 90);
        anchor.style.top = '150px';

        expect(document.documentElement.scrollTop).toBe(90);
        expect(getGap(positionMethod)).toEqual({x: 0, y: 10});
      },
    );

    test.each(['absolute', 'fixed'] as const)(
      'positions a %s floating on a scrolled page',
      (positionMethod) => {
        document.body.style.height = '5000px';
        anchor.style.top = '250px';
        window.scrollTo(0, 90);

        expect(document.documentElement.scrollTop).toBe(90);
        expect(getGap(positionMethod)).toEqual({x: 0, y: 10});
      },
    );

    test.each([
      {direction: 'ltr', start: 100, end: 150},
      {direction: 'rtl', start: 150, end: 100},
    ])('aligns to the $direction start and end', ({direction, start, end}) => {
      floating.style.direction = direction;

      expect(compute('top', 'start')).toMatchObject({align: 'start', x: start});
      expect(compute('top', 'end')).toMatchObject({align: 'end', x: end});
    });

    test('offsets the alignment away from the edge it is aligned to', () => {
      expect(compute('top', 'start', {alignOffset: 10}).x).toBe(110);
      expect(compute('top', 'end', {alignOffset: 10}).x).toBe(140);
    });

    test('offsets by the result of a function', () => {
      const sideOffset = vi.fn(() => 7);

      expect(
        compute('top', 'start', {sideOffset, alignOffset: () => 9}),
      ).toMatchObject({x: 109, y: window.innerHeight - 87});
      expect(sideOffset).toHaveBeenCalledWith({
        side: 'top',
        align: 'start',
        anchor: {width: 100, height: 20},
        floating: {width: 50, height: 40},
      });
    });

    test('moves into the layout viewport while pinch-zoomed', () => {
      // Zoomed in and panned 40px to the right.
      vi.stubGlobal(
        'visualViewport',
        Object.assign(new EventTarget(), {
          width: 300,
          height: 300,
          offsetLeft: 40,
          offsetTop: 0,
          scale: 2,
        }),
      );
      anchor.style.left = '0';
      anchor.style.top = '100px';

      expect(
        compute('bottom', 'start', {
          collisionAvoidance: {side: 'none', align: 'shift'},
          sticky: true,
        }).x,
      ).toBe(5);
      // The space that's visible.
      expect(floating.style.getPropertyValue('--available-height')).toBe(
        '290px',
      );
    });

    test.each(['left', 'right'] as const)(
      'keeps a sticky popup on the %s above the keyboard',
      (side) => {
        vi.stubGlobal(
          'visualViewport',
          Object.assign(new EventTarget(), {
            width: document.documentElement.clientWidth,
            height: 300,
            offsetLeft: 0,
            offsetTop: 0,
            scale: 1,
          }),
        );
        anchor.style.top = '460px';
        expect(compute(side, 'center', {sticky: true})).toMatchObject({
          side,
          y: 255,
        });
      },
    );

    test('stays in the visible area when sticky while a keyboard is open', () => {
      // The keyboard covers the bottom, and the page is panned 200px down.
      vi.stubGlobal(
        'visualViewport',
        Object.assign(new EventTarget(), {
          width: document.documentElement.clientWidth,
          height: 300,
          offsetLeft: 0,
          offsetTop: 200,
          scale: 1,
        }),
      );
      anchor.style.top = '-200px';

      expect(compute('bottom', 'start', {sticky: true}).y).toBe(205);
      // Only moves with its anchor.
      expect(compute('bottom', 'start').y).toBe(-180);
      // Stays at the edge of the layout viewport when it can't flip.
      expect(
        compute('bottom', 'start', {
          collisionAvoidance: {side: 'none'},
          sticky: true,
        }).y,
      ).toBe(5);
    });

    test.each([
      ['start', 212],
      ['end', 88],
    ] as const)(
      'keeps an offset past the edge of its anchor (%s)',
      (align, x) => {
        anchor.style.left = '200px';
        anchor.style.width = '0';
        floating.style.width = '100px';

        expect(compute('top', align, {alignOffset: 12}).x).toBe(x);
      },
    );

    test("a large collisionPadding doesn't move it while it fits", () => {
      const arrow = document.createElement('div');
      arrow.style.cssText = 'width: 10px; height: 10px;';
      floating.append(arrow);
      anchor.style.top = '200px';

      expect(
        compute('right', 'center', {arrow, collisionPadding: 40}),
      ).toMatchObject({y: 190, arrowUncentered: false});
    });

    test('leaves with its anchor unless it is sticky', () => {
      anchor.style.left = '-200px';

      // Stops at the edge of the anchor.
      expect(compute('top', 'start').x).toBe(-100);
      expect(compute('top', 'start', {sticky: true}).x).toBe(5);

      anchor.style.top = `${window.innerHeight + 100}px`;
      const collisionAvoidance = {side: 'none'} as const;
      expect(compute('bottom', 'start', {collisionAvoidance}).y).toBe(
        window.innerHeight + 120,
      );
      expect(
        compute('bottom', 'start', {collisionAvoidance, sticky: true}).y,
      ).toBe(window.innerHeight - 45);
    });

    test('moves over the anchor with side: shift', () => {
      expect(
        compute('bottom', 'start', {collisionAvoidance: {side: 'shift'}}),
      ).toMatchObject({side: 'bottom', y: window.innerHeight - 45});
    });

    test.each([
      {fallbackAxisSide: 'start', side: 'left'},
      {fallbackAxisSide: 'end', side: 'right'},
      {fallbackAxisSide: 'none', side: 'bottom'},
      {fallbackAxisSide: undefined, side: 'bottom'},
    ] as const)(
      'falls back to $side with fallbackAxisSide: $fallbackAxisSide',
      ({fallbackAxisSide, side}) => {
        floating.style.height = `${window.innerHeight - 10}px`;
        anchor.style.top = '200px';

        expect(
          compute('bottom', 'center', {collisionAvoidance: {fallbackAxisSide}})
            .side,
        ).toBe(side);
      },
    );

    describe('collision boundary', () => {
      const collisionAvoidance = {side: 'none', align: 'shift'} as const;

      test('stays inside an element, or where several overlap', () => {
        const wide = appendContainer(
          'position: absolute; left: 0; top: 0; width: 140px; height: 700px;',
        );
        const narrow = appendContainer(
          'position: absolute; left: 0; top: 0; width: 130px; height: 700px;',
        );
        const options = {collisionPadding: 0, collisionAvoidance};

        expect(
          compute('top', 'start', {...options, collisionBoundary: wide}).x,
        ).toBe(90);
        expect(
          compute('top', 'start', {
            ...options,
            collisionBoundary: [wide, narrow],
          }).x,
        ).toBe(80);
      });

      test('uses the clipping ancestors when it is null', () => {
        expect(compute('bottom', 'center', {collisionBoundary: null})).toEqual(
          compute('bottom', 'center'),
        );
      });

      test('takes a padding per side', () => {
        const options = {
          collisionBoundary: new DOMRect(0, 0, 140, window.innerHeight),
          collisionAvoidance,
        };

        expect(
          compute('top', 'start', {...options, collisionPadding: {right: 20}})
            .x,
        ).toBe(70);
        expect(
          compute('top', 'start', {...options, collisionPadding: {left: 20}}).x,
        ).toBe(90);
      });
    });

    describe('CSS variables', () => {
      const getVariable = (name: string) =>
        floating.style.getPropertyValue(name);

      test('are the sizes and the point that faces the anchor', () => {
        const {clientWidth} = document.documentElement;
        compute('top', 'start', {sideOffset: 4});

        expect(getVariable('--anchor-width')).toBe('100px');
        expect(getVariable('--anchor-height')).toBe('20px');
        expect(getVariable('--available-width')).toBe(`${clientWidth - 10}px`);
        expect(getVariable('--available-height')).toBe(
          `${window.innerHeight - 49}px`,
        );
        expect(getVariable('--transform-origin')).toBe('0% calc(100% + 4px)');
      });

      test('keep limiting the size when there is no space', () => {
        anchor.style.top = `${window.innerHeight + 20}px`;
        floating.style.maxHeight = 'var(--available-height)';
        compute('bottom', 'start', {collisionAvoidance: {side: 'none'}});

        expect(getVariable('--available-height')).toBe('0px');
        expect(floating.offsetHeight).toBe(0);
      });
    });

    describe('a hidden virtual anchor', () => {
      function isHidden(rect: DOMRect, contextElement?: Element) {
        const virtual = {getBoundingClientRect: () => rect, contextElement};
        return computePosition(virtual, floating).anchorHidden;
      }

      test('is visible as a point at the edge', () => {
        expect(isHidden(new DOMRect(0, 100))).toBe(false);
        expect(isHidden(new DOMRect(100, 0))).toBe(false);
        expect(isHidden(new DOMRect(-1, 100))).toBe(true);
        expect(isHidden(new DOMRect(window.innerWidth, 100))).toBe(true);
      });

      test('is clipped by the context element that scrolls it', () => {
        const editor = appendContainer(
          'position: absolute; left: 0; top: 100px; width: 200px; height: 200px; overflow: auto;',
        );

        expect(isHidden(new DOMRect(0, 150, 0, 20), editor)).toBe(false);
        expect(isHidden(new DOMRect(0, 40, 0, 20), editor)).toBe(true);
        editor.style.overflow = 'visible';
        expect(isHidden(new DOMRect(0, 40, 0, 20), editor)).toBe(false);
      });
    });

    test('finds the containing block of its position method before it is applied', () => {
      const container = appendContainer(
        'position: relative; margin: 30px; height: 100px;',
      );
      container.append(floating);
      anchor.style.top = '10px';
      // The floating element is fixed until its first position is known.
      floating.style.position = 'fixed';

      expect(getGap()).toEqual({x: 0, y: 10});
    });

    describe.each(['none', 'scale(1.5)'])(
      'CSS zoom (container transform: %s)',
      (transform) => {
        test.each([
          {container: 1, wrapper: 1, floating: 2},
          {container: 1, wrapper: 2, floating: 1},
          {container: 2, wrapper: 1, floating: 1},
          {container: 2, wrapper: 1.5, floating: 0.5},
        ])(
          'container: $container, static wrapper: $wrapper, floating: $floating',
          (zoom) => {
            const container = appendContainer(
              `position: relative; left: 40px; top: 30px; width: 300px; height: 200px; border: 5px solid; transform-origin: 0 0; transform: ${transform}; zoom: ${zoom.container};`,
            );
            const wrapper = document.createElement('div');
            wrapper.style.cssText = `padding: 7px; zoom: ${zoom.wrapper};`;
            container.append(wrapper);
            wrapper.append(floating);
            floating.style.zoom = String(zoom.floating);
            floating.style.inset = '0 auto auto 0';
            anchor.style.left = '110px';
            anchor.style.top = '90px';

            const {x, y} = compute('bottom', 'start', {
              collisionAvoidance: {side: 'none', align: 'none'},
            });
            floating.style.translate = `${x}px ${y}px`;
            const rect = floating.getBoundingClientRect();
            const anchorRect = anchor.getBoundingClientRect();
            expect(Math.abs(rect.left - anchorRect.left)).toBeLessThan(1.6);
            expect(Math.abs(rect.top - anchorRect.bottom)).toBeLessThan(1.6);
          },
        );
      },
    );

    test('tracks an anchor in a padded iframe', async () => {
      const iframe = document.createElement('iframe');
      iframe.style.cssText =
        'position: absolute; left: 50px; top: 60px; width: 200px; height: 100px; border: 3px solid; padding: 7px;';
      document.body.append(iframe);
      const body = iframe.contentDocument!.body;
      body.style.height = '1000px';
      body.append(anchor);
      anchor.style.left = '20px';
      anchor.style.top = '30px';

      const result = compute('bottom', 'start');
      expect(result).toMatchObject({x: 80, y: 120});
      expect(result.anchorHidden).toBe(false);

      iframe.contentWindow!.scrollTo(0, 60);
      expect(compute('bottom', 'start').anchorHidden).toBe(true);
    });

    test.each(['viewport', 'scroll container'])(
      'hides an anchor in an iframe that the %s clips',
      (clippedBy) => {
        const container = appendContainer(
          `position: absolute; left: 0; top: 0; width: 200px; height: 100px; overflow: ${
            clippedBy === 'viewport' ? 'visible' : 'hidden'
          };`,
        );
        const iframe = document.createElement('iframe');
        iframe.style.cssText =
          'position: absolute; left: 0; top: 0; width: 200px; height: 100px;';
        container.append(iframe);
        iframe.contentDocument!.body.append(anchor);
        anchor.style.top = '30px';
        expect(compute('bottom', 'start').anchorHidden).toBe(false);

        iframe.style.top =
          clippedBy === 'viewport' ? `${window.innerHeight}px` : '100px';
        expect(compute('bottom', 'start').anchorHidden).toBe(true);
      },
    );
  });
});
