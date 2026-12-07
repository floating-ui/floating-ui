import {afterEach, beforeEach, expect, test, vi} from 'vitest';

import type {isContainingBlock as IsContainingBlock} from '../src/dom';

let isContainingBlock: typeof IsContainingBlock;

function createRect(
  left: number,
  top: number,
  width: number,
  height: number,
): DOMRect {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    x: left,
    y: top,
    toJSON() {
      return {};
    },
  };
}

function mockProbeLayout(trapsFixed: boolean) {
  return vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: HTMLElement) {
      if (this.style.left === '37px') {
        return createRect(37, 37, 10, 10);
      }
      return trapsFixed ? createRect(37, 37, 1, 1) : createRect(0, 0, 1, 1);
    });
}

function fakeStyle(
  overrides: Record<string, string | undefined> = {},
): CSSStyleDeclaration {
  return {
    transform: 'none',
    translate: 'none',
    scale: 'none',
    rotate: 'none',
    perspective: 'none',
    backdropFilter: 'none',
    filter: 'none',
    willChange: 'auto',
    contain: 'none',
    display: 'block',
    containerType: 'normal',
    ...overrides,
  } as unknown as CSSStyleDeclaration;
}

function mockElementWithStyle(overrides: Record<string, string | undefined>) {
  const el = document.createElement('div');
  vi.spyOn(window, 'getComputedStyle').mockReturnValue(fakeStyle(overrides));
  return el;
}

beforeEach(async () => {
  vi.resetModules();
  ({isContainingBlock} = await import('../src/dom'));
});

afterEach(() => {
  vi.restoreAllMocks();
});

test.each([
  {containerType: 'inline-size', display: 'block'},
  {containerType: 'inline-size', display: 'flex'},
  {containerType: 'inline-size', display: 'grid'},
  {containerType: 'inline-size', display: 'inline-block'},
  {containerType: 'size', display: 'block'},
  {containerType: 'size', display: 'inline-flex'},
])(
  'treats container-type: $containerType with display: $display as a containing block when the browser traps fixed children',
  ({containerType, display}) => {
    mockProbeLayout(true);
    const el = mockElementWithStyle({containerType, display});

    expect(isContainingBlock(el)).toBe(true);
  },
);

test('does not treat container-type: normal or contain: size as a containing block even when probing traps', () => {
  mockProbeLayout(true);

  expect(
    isContainingBlock(fakeStyle({containerType: 'normal', display: 'block'})),
  ).toBe(false);
  expect(
    isContainingBlock(fakeStyle({contain: 'size', display: 'block'})),
  ).toBe(false);
});

test.each([
  'none',
  'contents',
  'inline',
  'inline list-item',
  'table-row',
  'table-row-group',
  'table-header-group',
  'table-footer-group',
  'table-column',
  'table-column-group',
  'ruby',
  'ruby-text',
])(
  'skips size containers with display: %s that lack layout containment',
  (display) => {
    mockProbeLayout(true);
    const el = mockElementWithStyle({containerType: 'inline-size', display});

    expect(isContainingBlock(el)).toBe(false);
  },
);

test('caches the probe result after one run and removes the probe element from document.body', () => {
  const rectSpy = mockProbeLayout(true);
  const appendSpy = vi.spyOn(document.body, 'appendChild');
  const initialCount = document.body.children.length;

  expect(
    isContainingBlock(
      mockElementWithStyle({containerType: 'inline-size', display: 'block'}),
    ),
  ).toBe(true);
  expect(
    isContainingBlock(fakeStyle({containerType: 'size', display: 'flex'})),
  ).toBe(true);

  expect(appendSpy).toHaveBeenCalledTimes(1);
  expect(rectSpy).toHaveBeenCalledTimes(2);
  expect(document.body.children.length).toBe(initialCount);
});

test('returns false and caches once in modern browsers where size containers do not trap fixed children', () => {
  const rectSpy = mockProbeLayout(false);
  const appendSpy = vi.spyOn(document.body, 'appendChild');

  expect(
    isContainingBlock(
      mockElementWithStyle({containerType: 'inline-size', display: 'block'}),
    ),
  ).toBe(false);
  expect(
    isContainingBlock(
      mockElementWithStyle({containerType: 'size', display: 'block'}),
    ),
  ).toBe(false);

  expect(appendSpy).toHaveBeenCalledTimes(1);
  expect(rectSpy).toHaveBeenCalledTimes(2);
});

test('returns false without layout (default jsdom zero-sized rects)', () => {
  expect(
    isContainingBlock(
      mockElementWithStyle({containerType: 'inline-size', display: 'block'}),
    ),
  ).toBe(false);
});

test('does not cache false when layout is temporarily unavailable (zero-width probe rect)', () => {
  const el = mockElementWithStyle({
    containerType: 'inline-size',
    display: 'block',
  });

  expect(isContainingBlock(el)).toBe(false);

  const rectSpy = mockProbeLayout(true);

  expect(isContainingBlock(el)).toBe(true);
  expect(isContainingBlock(el)).toBe(true);
  expect(rectSpy).toHaveBeenCalledTimes(2);
});

test('does not cache false when document.body is temporarily missing', () => {
  mockProbeLayout(true);
  const originalBody = document.body;
  const bodySpy = vi
    .spyOn(document, 'body', 'get')
    .mockReturnValue(null as unknown as HTMLElement);

  expect(
    isContainingBlock(
      fakeStyle({containerType: 'inline-size', display: 'block'}),
    ),
  ).toBe(false);

  bodySpy.mockRestore();
  expect(document.body).toBe(originalBody);

  expect(
    isContainingBlock(
      fakeStyle({containerType: 'inline-size', display: 'block'}),
    ),
  ).toBe(true);
});
