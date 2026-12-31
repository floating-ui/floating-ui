import {afterEach, expect, test, vi} from 'vitest';

import {
  getDocumentElement,
  getNodeName,
  getOverflowAncestors,
  isOverflowElement,
} from '../src/dom';

afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

test('`isOverflowElement` can be passed to array methods', () => {
  document.body.innerHTML = `
    <div style="overflow: hidden"></div>
    <div style="overflow: visible"></div>
    <div style="overflow: hidden; display: inline"></div>
  `;
  const [hidden, ...others] = Array.from(document.body.children);
  expect([hidden, ...others].filter(isOverflowElement)).toEqual([hidden]);
});

test('elements exposed as named properties of the window are ignored', () => {
  // Browsers do this for elements with an `id`, but jsdom's global doesn't.
  vi.stubGlobal('ownerDocument', document.createElement('div'));
  vi.stubGlobal('nodeName', document.createElement('div'));
  expect(getDocumentElement(window)).toBe(document.documentElement);
  expect(getNodeName(window)).toBe('#document');
});

test('the overflow ancestors of an <iframe> document include its window and those of the <iframe>', () => {
  document.body.innerHTML = `<div style="overflow: auto"><iframe></iframe></div>`;
  const iframe = document.querySelector('iframe')!;
  const ancestors = getOverflowAncestors(iframe.contentDocument!);
  expect(ancestors).toContain(iframe.contentWindow);
  expect(ancestors).toContain(iframe.parentElement);
  expect(ancestors).toContain(window);
});

test('walks deep trees across multiple scroll containers', () => {
  // Model the parent links without asking jsdom to attach a deep subtree.
  let node: HTMLElement = document.body;
  const scrollers: HTMLElement[] = [];
  for (let i = 0; i < 18000; i++) {
    const child = document.createElement('div');
    Object.defineProperty(child, 'parentNode', {value: node});
    if (i % 100 === 0) {
      child.style.overflow = 'auto';
      scrollers.push(child);
    }
    node = child;
  }

  vi.stubGlobal('getComputedStyle', (element: HTMLElement) => element.style);
  expect(getOverflowAncestors(node)).toEqual([...scrollers.reverse(), window]);
});
