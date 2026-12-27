import {afterEach, expect, test} from 'vitest';

import {computePosition, platform} from '../../src';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSVG() {
  return document.createElementNS(SVG_NS, 'svg');
}

afterEach(() => {
  document.body.removeAttribute('style');
  document.body.replaceChildren();
});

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

test('fixed SVG ignores a non-containing positioned ancestor and uses window', async () => {
  const container = document.createElement('div');
  container.style.position = 'relative';
  const svg = createSVG();
  svg.style.position = 'fixed';
  container.append(svg);
  document.body.append(container);

  expect(await platform.getOffsetParent?.(svg)).toBe(window);
});

test('fixed SVG uses a transformed containing block ancestor instead of a closer positioned ancestor', async () => {
  const outer = document.createElement('div');
  outer.style.transform = 'translateX(20px)';
  const inner = document.createElement('div');
  inner.style.position = 'relative';
  const svg = createSVG();
  svg.style.position = 'fixed';
  inner.append(svg);
  outer.append(inner);
  document.body.append(outer);

  expect(await platform.getOffsetParent?.(svg)).toBe(outer);
});

test('fixed SVG uses a transformed <body> as its offset parent', async () => {
  const svg = createSVG();
  svg.style.position = 'fixed';
  document.body.style.transform = 'translateX(24px)';
  document.body.append(svg);

  expect(await platform.getOffsetParent?.(svg)).toBe(document.body);
});

test('fixed SVG nested inside another SVG finds an outer transformed ancestor', async () => {
  const outer = document.createElement('div');
  outer.style.transform = 'translateX(20px)';
  const outerSvg = createSVG();
  const innerSvg = createSVG();
  innerSvg.style.position = 'fixed';
  outerSvg.append(innerSvg);
  outer.append(outerSvg);
  document.body.append(outer);

  expect(await platform.getOffsetParent?.(innerSvg)).toBe(outer);
});

test('SVG inside a transformed <g> skips the non-HTML SVG group and finds HTML containing block', async () => {
  const outer = document.createElement('div');
  outer.style.transform = 'translateX(20px)';
  const outerSvg = createSVG();
  const group = document.createElementNS(SVG_NS, 'g');
  group.style.transform = 'translateX(10px)';
  const innerSvg = createSVG();
  innerSvg.style.position = 'fixed';
  group.append(innerSvg);
  outerSvg.append(group);
  outer.append(outerSvg);
  document.body.append(outer);

  expect(await platform.getOffsetParent?.(innerSvg)).toBe(outer);
});

const hasTopLayer = typeof HTMLElement.prototype.showPopover === 'function';

test.runIf(hasTopLayer)(
  'fixed SVG inside a top-layer dialog does not escape to an outer containing block',
  async () => {
    const outer = document.createElement('div');
    outer.style.transform = 'translateX(20px)';
    const dialog = document.createElement('dialog');
    const svg = createSVG();
    svg.style.position = 'fixed';
    dialog.append(svg);
    outer.append(dialog);
    document.body.append(outer);
    dialog.showModal();
    try {
      expect(await platform.getOffsetParent?.(svg)).toBe(window);

      dialog.style.transform = 'translateX(10px)';
      expect(await platform.getOffsetParent?.(svg)).toBe(dialog);
    } finally {
      dialog.close();
    }
  },
);

test('absolute SVG uses a static containing block ancestor as its offset parent', async () => {
  const container = document.createElement('div');
  container.style.position = 'static';
  container.style.transform = 'translateX(20px)';
  const svg = createSVG();
  svg.style.position = 'absolute';
  container.append(svg);
  document.body.append(container);

  expect(await platform.getOffsetParent?.(svg)).toBe(container);
});

test('absolute SVG uses a positioned or transformed <body> as its offset parent', async () => {
  const svg = createSVG();
  svg.style.position = 'absolute';
  document.body.style.position = 'relative';
  document.body.append(svg);
  expect(await platform.getOffsetParent?.(svg)).toBe(document.body);

  document.body.removeAttribute('style');
  document.body.style.transform = 'translateX(24px)';
  expect(await platform.getOffsetParent?.(svg)).toBe(document.body);
});

test('absolute SVG inside default unpositioned containers and detached subtrees falls back to window', async () => {
  const container = document.createElement('div');
  const svg = createSVG();
  svg.style.position = 'absolute';
  container.append(svg);
  document.body.append(container);

  expect(await platform.getOffsetParent?.(svg)).toBe(window);

  const detached = document.createElement('div');
  const detachedSvg = createSVG();
  detachedSvg.style.position = 'absolute';
  detached.append(detachedSvg);

  expect(await platform.getOffsetParent?.(detachedSvg)).toBe(window);
});

const inBrowser = typeof IntersectionObserver === 'function';

test.runIf(inBrowser)(
  'fixed SVG floating element aligns with reference inside a relative ancestor',
  async () => {
    const container = document.createElement('div');
    container.style.cssText =
      'position:relative;margin-top:60px;margin-left:40px';
    const reference = document.createElement('div');
    reference.style.cssText = 'width:80px;height:24px';
    const svg = createSVG();
    svg.style.cssText = 'position:fixed;width:40px;height:20px';
    container.append(reference, svg);
    document.body.append(container);

    const {x, y} = await computePosition(
      reference,
      svg as unknown as HTMLElement,
      {
        placement: 'bottom-start',
        strategy: 'fixed',
      },
    );
    Object.assign(svg.style, {left: `${x}px`, top: `${y}px`});

    const referenceRect = reference.getBoundingClientRect();
    const svgRect = svg.getBoundingClientRect();
    expect(svgRect.left).toBeCloseTo(referenceRect.left);
    expect(svgRect.top).toBeCloseTo(referenceRect.bottom);
  },
);

test.runIf(inBrowser)(
  'absolute SVG floating element aligns with reference inside a transformed static ancestor',
  async () => {
    const container = document.createElement('div');
    container.style.cssText =
      'transform:translate(32px, 18px);margin-top:40px;margin-left:20px';
    const reference = document.createElement('div');
    reference.style.cssText = 'width:80px;height:24px';
    const svg = createSVG();
    svg.style.cssText = 'position:absolute;width:40px;height:20px';
    container.append(reference, svg);
    document.body.append(container);

    const {x, y} = await computePosition(
      reference,
      svg as unknown as HTMLElement,
      {
        placement: 'bottom-start',
        strategy: 'absolute',
      },
    );
    Object.assign(svg.style, {left: `${x}px`, top: `${y}px`});

    const referenceRect = reference.getBoundingClientRect();
    const svgRect = svg.getBoundingClientRect();
    expect(svgRect.left).toBeCloseTo(referenceRect.left);
    expect(svgRect.top).toBeCloseTo(referenceRect.bottom);
  },
);
