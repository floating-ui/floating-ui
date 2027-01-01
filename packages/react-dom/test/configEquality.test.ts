import {act, renderHook} from '@testing-library/react';
import {vi} from 'vitest';

import {offset, platform, shift, useFloating} from '../src';
import {deepEqual} from '../src/utils/deepEqual';

test('two similar plain elements are different', () => {
  const element = document.createElement('div');
  expect(deepEqual(element, document.createElement('div'))).toBe(false);
  expect(deepEqual(element, element)).toBe(true);
});

test('detects switching a shift boundary between a DOMRect and an element', () => {
  const rect = shift({boundary: new DOMRect(0, 0, 500, 300)});
  const element = shift({boundary: document.createElement('div')});
  expect(deepEqual(rect, element)).toBe(false);
  expect(deepEqual(element, rect)).toBe(false);
});

test('detects a changed DOMRect boundary', () => {
  const previous = shift({boundary: new DOMRect(0, 0, 500, 300)});
  const same = shift({boundary: new DOMRect(0, 0, 500, 300)});
  const resized = shift({boundary: new DOMRect(0, 0, 400, 300)});
  const moved = shift({boundary: new DOMRect(10, 0, 500, 300)});

  expect(deepEqual(previous, same)).toBe(true);
  expect(deepEqual(previous, resized)).toBe(false);
  expect(deepEqual(previous, moved)).toBe(false);
});

test('a matching inherited property cannot hide a change in own keys', () => {
  const previous = {constructor: Object};
  const next = {value: 2};
  expect(deepEqual(previous, next)).toBe(false);
  expect(deepEqual(next, previous)).toBe(false);
});

test('switching between omitted and empty middleware does not remeasure', async () => {
  const elements = {
    reference: document.createElement('button'),
    floating: document.createElement('div'),
  };
  const getElementRects = vi.fn(platform.getElementRects);
  const {rerender} = renderHook(
    (explicit: boolean) =>
      useFloating({
        elements,
        platform: {...platform, getElementRects},
        middleware: explicit ? [] : undefined,
      }),
    {initialProps: false},
  );

  await act(async () => {});
  rerender(true);
  await act(async () => {});
  rerender(false);
  await act(async () => {});
  expect(getElementRects).toHaveBeenCalledTimes(1);
});

test('compares plain middleware dependencies with ownerDocument data', () => {
  const middleware = (height: number) => {
    const data = {ownerDocument: {defaultView: {height}}};
    return [offset(() => data.ownerDocument.defaultView.height, [data])];
  };

  expect(deepEqual(middleware(80), middleware(80))).toBe(true);
  expect(deepEqual(middleware(80), middleware(90))).toBe(false);
});
test('compares plain data shaped like a node with a document by value', () => {
  const data = (width: number) => ({
    nodeType: 1,
    ownerDocument: {defaultView: {width}},
  });
  expect(deepEqual(data(100), data(100))).toBe(true);
  expect(deepEqual(data(100), data(200))).toBe(false);
});
