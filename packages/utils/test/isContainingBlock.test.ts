import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';

// `isWebKit()` caches its result, so load a fresh module for each engine.
async function load(supported: Array<string>) {
  vi.stubGlobal('CSS', {
    supports: (property: string) => supported.includes(property),
  });
  return (await import('../src/dom')).isContainingBlock;
}

function css(style: Partial<CSSStyleDeclaration>) {
  return style as CSSStyleDeclaration;
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test.each([
  ['auto', true],
  ['hidden', true],
  ['visible', false],
] as const)('content-visibility: %s', async (contentVisibility, expected) => {
  const isContainingBlock = await load([]);
  expect(isContainingBlock(css({contentVisibility}))).toBe(expected);
});

describe.each([
  ['Safari < 26', ['-webkit-backdrop-filter'], false],
  ['Safari 26+', ['-webkit-backdrop-filter', 'anchor-name'], true],
  ['non-WebKit without anchor positioning', [], true],
  ['non-WebKit with anchor positioning', ['anchor-name'], true],
])('%s', (_name, supported, expected) => {
  test.each([{filter: 'blur(1px)'}, {backdropFilter: 'blur(1px)'}])(
    `%o ${expected ? 'creates' : 'does not create'} a containing block`,
    async (style) => {
      const isContainingBlock = await load(supported);
      expect(isContainingBlock(css(style))).toBe(expected);
    },
  );

  test('`none` filters do not create a containing block', async () => {
    const isContainingBlock = await load(supported);
    expect(
      isContainingBlock(css({filter: 'none', backdropFilter: 'none'})),
    ).toBe(false);
  });

  test('`will-change: filter` creates a containing block', async () => {
    const isContainingBlock = await load(supported);
    expect(isContainingBlock(css({willChange: 'filter'}))).toBe(true);
  });
});
