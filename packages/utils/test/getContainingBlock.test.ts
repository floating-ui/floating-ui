import {afterEach, expect, test} from 'vitest';

import {getContainingBlock} from '../src/dom';

afterEach(() => {
  document.body.removeAttribute('style');
  document.body.replaceChildren();
});

test('returns null when no ancestor is a containing block', () => {
  const child = document.createElement('div');
  document.body.append(child);
  expect(getContainingBlock(child)).toBe(null);
});

test('returns the closest ancestor that is a containing block', () => {
  const outer = document.createElement('div');
  outer.style.transform = 'translateX(1px)';
  const inner = document.createElement('div');
  inner.style.transform = 'translateX(1px)';
  const child = document.createElement('div');
  inner.append(child);
  outer.append(inner);
  document.body.append(outer);
  expect(getContainingBlock(child)).toBe(inner);
});

test('returns <body> when it has a transform', () => {
  const child = document.createElement('div');
  document.body.style.transform = 'translateX(24px)';
  document.body.append(child);
  expect(getContainingBlock(child)).toBe(document.body);
});

test('returns <body> when it has a filter', () => {
  const child = document.createElement('div');
  document.body.style.filter = 'blur(0)';
  document.body.append(child);
  expect(getContainingBlock(child)).toBe(document.body);
});

test('does not return <html>', () => {
  const child = document.createElement('div');
  document.documentElement.style.transform = 'translateX(24px)';
  document.body.append(child);
  try {
    expect(getContainingBlock(child)).toBe(null);
  } finally {
    document.documentElement.removeAttribute('style');
  }
});
