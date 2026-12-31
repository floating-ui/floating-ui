import {isContainingBlock} from '../src/dom';

test.each([
  ['transform-origin', false],
  ['opacity, text-transform', false],
  ['perspective-origin, opacity', false],
  ['--scale', false],
  ['-webkit-transform-origin', false],
  ['-webkit-transform', true],
  ['opacity, -webkit-transform', true],
  ['opacity, transform', true],
  ['translate, opacity', true],
  ['backdrop-filter', true],
])(
  'will-change: %s establishes a containing block: %s',
  (willChange, expected) => {
    const element = document.createElement('div');
    element.style.willChange = willChange;

    expect(isContainingBlock(element)).toBe(expected);
  },
);
