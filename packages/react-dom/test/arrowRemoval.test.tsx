import {act, render} from '@testing-library/react';
import * as React from 'react';

import {arrow, type Middleware, platform, useFloating} from '../src';

// jsdom has no layout, so give the arrow the size that shifts the popup.
const sizedPlatform = {
  ...platform,
  getElementRects: () => ({
    reference: {x: 100, y: 100, width: 10, height: 10},
    floating: {x: 0, y: 0, width: 100, height: 40},
  }),
  getDimensions: () => ({width: 10, height: 10}),
};

function App({
  active,
  hasArrow,
  onData,
}: {
  active: 'first' | 'second';
  hasArrow: boolean;
  onData: (x: number) => void;
}) {
  const first = React.useRef<HTMLDivElement>(null);
  const second = React.useRef<HTMLDivElement>(null);
  const {refs, x} = useFloating({
    placement: 'bottom-start',
    platform: sizedPlatform,
    middleware: [
      arrow({element: active === 'first' ? first : second, padding: 12}),
    ] as Middleware[],
  });
  onData(x);
  return (
    <>
      <button ref={refs.setReference} />
      <div ref={refs.setFloating}>
        {active === 'first' && hasArrow && <div ref={first} />}
      </div>
    </>
  );
}

test.each([
  {name: 'the ref changes', next: {active: 'second', hasArrow: true}},
  {name: 'the ref stays the same', next: {active: 'first', hasArrow: false}},
] as const)('updates when the arrow is removed and $name', async ({next}) => {
  let x = NaN;
  const onData = (value: number) => {
    x = value;
  };
  const {rerender} = render(<App active="first" hasArrow onData={onData} />);
  await act(async () => {});
  expect(x).not.toBe(100);

  rerender(<App {...next} onData={onData} />);
  await act(async () => {});
  expect(x).toBe(100);
});
