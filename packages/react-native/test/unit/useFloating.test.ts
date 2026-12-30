// @vitest-environment jsdom
import {act, cleanup, renderHook} from '@testing-library/react';
import type {Middleware} from '@floating-ui/core';
import {afterEach, expect, test, vi} from 'vitest';

import {useFloating} from '../../src/useFloating';

vi.mock('react-native', () => ({
  NativeModules: {},
  Dimensions: {get: () => ({width: 411, height: 800})},
  Platform: {OS: 'ios'},
  StatusBar: {},
}));

afterEach(cleanup);

test('a late update cannot overwrite a newer position', async () => {
  const finish: Array<(x: number) => void> = [];
  const middleware: Middleware = {
    name: 'delayed',
    fn: () =>
      new Promise<{x: number}>((resolve) => {
        finish.push((x) => resolve({x}));
      }),
  };
  const view = {
    measure(
      callback: (x: number, y: number, width: number, height: number) => void,
    ) {
      callback(0, 0, 100, 50);
    },
  };
  const elements = {reference: view, floating: {...view}};
  const {result} = renderHook(() =>
    useFloating({elements, middleware: [middleware]}),
  );

  // The first update is scheduled in an animation frame.
  await act(() => vi.waitFor(() => expect(finish).toHaveLength(1)));
  await act(async () => {
    result.current.update();
    result.current.update();
  });

  // A pending third update should not prevent the second from making progress.
  await act(async () => finish[1](20));
  expect(result.current.x).toBe(20);
  await act(async () => finish[0](10));
  expect(result.current.x).toBe(20);
  await act(async () => finish[2](30));
  expect(result.current.x).toBe(30);
});
